-- 0003_moderation_and_upload_metadata.sql
-- Add Vercel Blob upload metadata, transparent downtime baseline, and moderation reports.

ALTER TABLE factories
    ADD COLUMN IF NOT EXISTS baseline_manual_sourcing_hours NUMERIC(6, 2) NOT NULL DEFAULT 4.00
    CHECK (baseline_manual_sourcing_hours >= 0);

CREATE TABLE IF NOT EXISTS part_uploads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploaded_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blob_url TEXT NOT NULL,
    blob_pathname TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_part_uploads_user ON part_uploads(uploaded_by_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('supplier', 'factory', 'request')),
    target_id UUID NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
    admin_notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at DESC);
