-- 0001_initial_schema.sql
-- Core normalized schema for Industrial Spare Parts Procurement Platform

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================================
-- Users & Organizations
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('factory', 'supplier', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS factories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    organization_name TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    phone TEXT NOT NULL,
    downtime_cost_per_hour NUMERIC(12, 2) NULL CHECK (downtime_cost_per_hour IS NULL OR downtime_cost_per_hour >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    business_name TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    phone TEXT NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'suspended')),
    reliability_score NUMERIC(4, 2) NOT NULL DEFAULT 5.00 CHECK (reliability_score >= 0 AND reliability_score <= 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_verification_status ON suppliers(verification_status);
CREATE INDEX IF NOT EXISTS idx_suppliers_geo ON suppliers(latitude, longitude);

-- ============================================================================
-- Parts Catalog, Inventory & Equivalents
-- ============================================================================

CREATE TABLE IF NOT EXISTS parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    part_number TEXT NOT NULL UNIQUE,
    normalized_part_number TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    manufacturer TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parts_normalized_part_number ON parts(normalized_part_number);
CREATE INDEX IF NOT EXISTS idx_parts_name_trgm ON parts USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_parts_norm_trgm ON parts USING GIN (normalized_part_number gin_trgm_ops);

CREATE TABLE IF NOT EXISTS supplier_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    part_id UUID NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
    quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (supplier_id, part_id)
);

CREATE INDEX IF NOT EXISTS idx_supplier_inventory_part ON supplier_inventory(part_id);
CREATE INDEX IF NOT EXISTS idx_supplier_inventory_supplier ON supplier_inventory(supplier_id);

CREATE TABLE IF NOT EXISTS part_equivalents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_part_id UUID NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
    equivalent_part_id UUID NOT NULL REFERENCES parts(id) ON DELETE CASCADE,
    manufacturer TEXT NOT NULL DEFAULT '',
    verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (original_part_id <> equivalent_part_id),
    UNIQUE (original_part_id, equivalent_part_id)
);

CREATE INDEX IF NOT EXISTS idx_part_equivalents_original ON part_equivalents(original_part_id);
CREATE INDEX IF NOT EXISTS idx_part_equivalents_equivalent ON part_equivalents(equivalent_part_id);

-- ============================================================================
-- Procurement Requests, Matches, Responses & Tokens
-- ============================================================================

CREATE TABLE IF NOT EXISTS requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    factory_id UUID NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
    part_id UUID NULL REFERENCES parts(id) ON DELETE SET NULL,
    part_number TEXT NOT NULL,
    normalized_part_number TEXT NOT NULL DEFAULT '',
    part_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    urgency TEXT NOT NULL CHECK (urgency IN ('normal', 'high', 'critical')),
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NULL,
    location_label TEXT NOT NULL DEFAULT '',
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'responded', 'confirmed', 'cancelled', 'expired')),
    confirmed_supplier_id UUID NULL REFERENCES suppliers(id) ON DELETE SET NULL,
    confirmed_response_id UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    first_response_at TIMESTAMPTZ NULL,
    confirmed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_factory_created ON requests(factory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);

CREATE TABLE IF NOT EXISTS supplier_matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    part_id UUID NULL REFERENCES parts(id) ON DELETE SET NULL,
    match_type TEXT NOT NULL CHECK (match_type IN ('exact', 'normalized', 'equivalent', 'fuzzy')),
    match_score NUMERIC(5, 4) NOT NULL CHECK (match_score >= 0 AND match_score <= 1),
    rank_score NUMERIC(9, 4) NOT NULL DEFAULT 0,
    distance_km NUMERIC(8, 2) NOT NULL CHECK (distance_km >= 0),
    notification_status TEXT NOT NULL DEFAULT 'pending' CHECK (notification_status IN ('pending', 'link_generated', 'shared', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (request_id, supplier_id)
);

CREATE INDEX IF NOT EXISTS idx_supplier_matches_request_rank ON supplier_matches(request_id, rank_score DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_matches_supplier ON supplier_matches(supplier_id);

CREATE TABLE IF NOT EXISTS supplier_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    response_status TEXT NOT NULL CHECK (response_status IN ('available', 'unavailable')),
    available_quantity INTEGER NULL CHECK (available_quantity IS NULL OR available_quantity >= 0),
    unit_price NUMERIC(12, 2) NULL CHECK (unit_price IS NULL OR unit_price >= 0),
    total_price NUMERIC(14, 2) NULL CHECK (total_price IS NULL OR total_price >= 0),
    pickup_time TEXT NOT NULL DEFAULT '',
    remarks TEXT NOT NULL DEFAULT '',
    responded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (request_id, supplier_id)
);

CREATE INDEX IF NOT EXISTS idx_supplier_responses_request ON supplier_responses(request_id);
CREATE INDEX IF NOT EXISTS idx_supplier_responses_supplier ON supplier_responses(supplier_id);

ALTER TABLE requests
    DROP CONSTRAINT IF EXISTS fk_requests_confirmed_response;
ALTER TABLE requests
    ADD CONSTRAINT fk_requests_confirmed_response
    FOREIGN KEY (confirmed_response_id) REFERENCES supplier_responses(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS supplier_response_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (request_id, supplier_id)
);

CREATE INDEX IF NOT EXISTS idx_response_tokens_expires ON supplier_response_tokens(expires_at);
