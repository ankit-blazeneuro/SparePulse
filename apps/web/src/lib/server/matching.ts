import type { MatchType, SupplierMatch, VerificationStatus } from "@sparepulse/shared";
import { dbQuery, dbQueryOne, type DBClient } from "./db";
import { normalizePartNumber } from "./parts";

const EARTH_RADIUS_KM = 6371.0;

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = degToRad(lat2 - lat1);
  const dLng = degToRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(degToRad(lat1)) *
      Math.cos(degToRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function estimatedTravelKm(straightKm: number): number {
  return Math.round(straightKm * 1.28 * 100) / 100;
}

export function computeRankScore(
  matchType: MatchType,
  confidence: number,
  availableQty: number,
  requestedQty: number,
  distanceKm: number,
  reliability: number,
): number {
  let tierBase: number;
  switch (matchType) {
    case "exact":
      tierBase = 1000.0;
      break;
    case "normalized":
      tierBase = 800.0;
      break;
    case "equivalent":
      tierBase = 600.0;
      break;
    default:
      tierBase = 200.0 + confidence * 100.0;
  }

  let stockScore = 0.0;
  if (requestedQty > 0) {
    if (availableQty >= requestedQty) {
      stockScore = 80.0;
    } else if (availableQty > 0) {
      stockScore = 40.0 * (availableQty / requestedQty);
    }
  }

  const proximityScore = Math.max(0.0, 70.0 - distanceKm * 0.35);
  const reliabilityScore = Math.max(0.0, Math.min(5.0, reliability)) * 10.0;

  return tierBase + stockScore + proximityScore + reliabilityScore;
}

function tierPriority(t: MatchType): number {
  switch (t) {
    case "exact":
      return 4;
    case "normalized":
      return 3;
    case "equivalent":
      return 2;
    default:
      return 1;
  }
}

interface CandidateRow {
  supplier_id: string;
  business_name: string;
  phone: string;
  address: string;
  latitude: number;
  longitude: number;
  reliability_score: string | number;
  verification_status: VerificationStatus;
  part_id: string;
  part_number: string;
  part_name: string;
  manufacturer: string;
  quantity_available: number;
  unit_price: string | number;
  currency: string;
  match_type?: MatchType;
  sim?: number;
}

export interface MatchInput {
  partNumber: string;
  partName: string;
  requestedQuantity: number;
  factoryLat: number;
  factoryLng: number;
  limit?: number;
}

export async function findMatches(
  client: DBClient,
  input: MatchInput,
): Promise<{ matches: SupplierMatch[]; identifiedPartId: string | null }> {
  const limit = input.limit && input.limit > 0 ? input.limit : 25;
  const rawPartNum = input.partNumber.trim();
  const normPartNum = normalizePartNumber(rawPartNum);
  const partName = input.partName.trim();

  let identifiedPartId: string | null = null;
  if (rawPartNum || normPartNum) {
    const partRow = await dbQueryOne<{ id: string }>(
      `SELECT id
       FROM parts
       WHERE LOWER(part_number) = LOWER($1)
          OR ($2 <> '' AND normalized_part_number = $2)
       ORDER BY CASE WHEN LOWER(part_number) = LOWER($1) THEN 0 ELSE 1 END
       LIMIT 1`,
      [rawPartNum, normPartNum],
      client,
    );
    if (partRow) {
      identifiedPartId = partRow.id;
    }
  }

  const bestBySupplier = new Map<string, SupplierMatch>();

  const addCandidate = (
    c: CandidateRow,
    matchType: MatchType,
    confidence: number,
  ) => {
    const reliability = Number(c.reliability_score);
    const dist = haversineKm(
      input.factoryLat,
      input.factoryLng,
      Number(c.latitude),
      Number(c.longitude),
    );
    const travel = estimatedTravelKm(dist);
    const rank = computeRankScore(
      matchType,
      confidence,
      c.quantity_available,
      input.requestedQuantity,
      dist,
      reliability,
    );

    const match: SupplierMatch = {
      id: "",
      requestId: "",
      supplierId: c.supplier_id,
      supplierName: c.business_name,
      supplierPhone: c.phone,
      supplierAddress: c.address,
      partId: c.part_id,
      matchingPartNumber: c.part_number,
      matchingPartName: c.part_name,
      manufacturer: c.manufacturer,
      matchType,
      matchConfidence: Math.round(confidence * 10000) / 10000,
      isFuzzyWarning: matchType === "fuzzy",
      rankScore: Math.round(rank * 100) / 100,
      availableQuantity: c.quantity_available,
      unitPrice: Number(c.unit_price),
      currency: c.currency,
      distanceKm: dist,
      estimatedTravelKm: travel,
      reliabilityScore: reliability,
      verificationStatus: c.verification_status,
      notificationStatus: "pending",
    };

    const existing = bestBySupplier.get(c.supplier_id);
    if (existing && existing.rankScore >= match.rankScore) {
      return;
    }
    bestBySupplier.set(c.supplier_id, match);
  };

  // Tier 1 & Tier 2: Exact and Normalized part number matches
  if (rawPartNum || normPartNum) {
    const res = await dbQuery<CandidateRow>(
      `SELECT
        s.id AS supplier_id, s.business_name, s.phone, s.address, s.latitude, s.longitude,
        s.reliability_score, s.verification_status,
        p.id AS part_id, p.part_number, p.name AS part_name, p.manufacturer,
        si.quantity_available, si.unit_price, si.currency,
        CASE
          WHEN LOWER(p.part_number) = LOWER($1) THEN 'exact'
          ELSE 'normalized'
        END AS match_type
       FROM supplier_inventory si
       JOIN suppliers s ON s.id = si.supplier_id
       JOIN parts p ON p.id = si.part_id
       WHERE s.verification_status = 'verified'
         AND si.quantity_available > 0
         AND (
           LOWER(p.part_number) = LOWER($1)
           OR ($2 <> '' AND p.normalized_part_number = $2)
         )`,
      [rawPartNum, normPartNum],
      client,
    );

    for (const row of res.rows) {
      const mt = (row.match_type ?? "normalized") as MatchType;
      addCandidate(row, mt, mt === "exact" ? 1.0 : 0.92);
    }

    // Tier 3: Verified equivalents
    const eqRes = await dbQuery<CandidateRow>(
      `SELECT
        s.id AS supplier_id, s.business_name, s.phone, s.address, s.latitude, s.longitude,
        s.reliability_score, s.verification_status,
        eq_part.id AS part_id, eq_part.part_number, eq_part.name AS part_name, eq_part.manufacturer,
        si.quantity_available, si.unit_price, si.currency
       FROM parts orig
       JOIN part_equivalents pe
         ON pe.original_part_id = orig.id AND pe.verification_status = 'verified'
       JOIN parts eq_part ON eq_part.id = pe.equivalent_part_id
       JOIN supplier_inventory si ON si.part_id = eq_part.id
       JOIN suppliers s ON s.id = si.supplier_id
       WHERE s.verification_status = 'verified'
         AND si.quantity_available > 0
         AND (
           LOWER(orig.part_number) = LOWER($1)
           OR ($2 <> '' AND orig.normalized_part_number = $2)
         )`,
      [rawPartNum, normPartNum],
      client,
    );

    for (const row of eqRes.rows) {
      addCandidate(row, "equivalent", 0.85);
    }
  }

  // Tier 4: Fuzzy similarity
  if (partName || normPartNum) {
    const fuzzyRes = await dbQuery<CandidateRow>(
      `SELECT
        s.id AS supplier_id, s.business_name, s.phone, s.address, s.latitude, s.longitude,
        s.reliability_score, s.verification_status,
        p.id AS part_id, p.part_number, p.name AS part_name, p.manufacturer,
        si.quantity_available, si.unit_price, si.currency,
        GREATEST(
          CASE WHEN $1 <> '' THEN similarity(p.name, $1) ELSE 0 END,
          CASE WHEN $2 <> '' THEN similarity(p.normalized_part_number, $2) ELSE 0 END
        ) AS sim
       FROM supplier_inventory si
       JOIN suppliers s ON s.id = si.supplier_id
       JOIN parts p ON p.id = si.part_id
       WHERE s.verification_status = 'verified'
         AND si.quantity_available > 0
         AND (
           ($1 <> '' AND similarity(p.name, $1) >= 0.22)
           OR ($2 <> '' AND similarity(p.normalized_part_number, $2) >= 0.45)
         )
       ORDER BY sim DESC
       LIMIT 40`,
      [partName, normPartNum],
      client,
    );

    for (const row of fuzzyRes.rows) {
      const sim = Number(row.sim ?? 0);
      const conf = 0.4 + 0.3 * Math.min(1.0, Math.max(0.0, sim));
      addCandidate(row, "fuzzy", conf);
    }
  }

  const matches = Array.from(bestBySupplier.values()).sort((a, b) => {
    const ti = tierPriority(a.matchType);
    const tj = tierPriority(b.matchType);
    if (ti !== tj) return tj - ti;
    if (a.rankScore !== b.rankScore) return b.rankScore - a.rankScore;
    return a.distanceKm - b.distanceKm;
  });

  return {
    matches: matches.slice(0, limit),
    identifiedPartId,
  };
}
