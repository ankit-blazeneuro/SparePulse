import { requireAuth } from "@/lib/server/auth";
import { dbQuery, dbQueryOne, withTx } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  internalError,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";
import { findMatches } from "@/lib/server/matching";
import { normalizePartNumber } from "@/lib/server/parts";
import { mapRequestRow, type RequestDbRow } from "@/lib/server/requests";

export const dynamic = "force-dynamic";

interface CreateRequestInput {
  partNumber?: string;
  partName?: string;
  quantity?: number;
  urgency?: string;
  locationLabel?: string;
  latitude?: number | null;
  longitude?: number | null;
  description?: string;
  imageUrl?: string | null;
}

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);

    const res = await dbQuery<RequestDbRow>(
      `SELECT
        r.id, r.factory_id, f.organization_name AS factory_name, r.part_id, r.part_number, r.part_name,
        r.quantity, r.urgency, r.description, r.image_url, r.location_label,
        r.latitude, r.longitude, r.status, r.confirmed_supplier_id, r.confirmed_response_id,
        r.created_at, r.updated_at, r.first_response_at, r.confirmed_at,
        COUNT(DISTINCT sm.id)::int AS match_count,
        COUNT(DISTINCT sr.id)::int AS response_count
       FROM requests r
       JOIN factories f ON f.id = r.factory_id
       LEFT JOIN supplier_matches sm ON sm.request_id = r.id
       LEFT JOIN supplier_responses sr ON sr.request_id = r.id
       WHERE f.user_id = $1
       GROUP BY r.id, f.organization_name
       ORDER BY r.created_at DESC
       LIMIT 100`,
      [claims.sub],
    );

    return jsonOk({
      requests: res.rows.map((row) => mapRequestRow(row)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const body = await parseJsonBody<CreateRequestInput>(req);

    const partNumber = (body.partNumber ?? "").trim();
    const partName = (body.partName ?? "").trim();
    const quantity = body.quantity;
    const urgency = (body.urgency ?? "").trim().toLowerCase();
    const description = (body.description ?? "").trim();
    const imageUrl = body.imageUrl ?? null;
    const lat = body.latitude ?? null;
    const lng = body.longitude ?? null;

    const details: Record<string, string> = {};
    if (partNumber.length < 2 || partNumber.length > 100) {
      details.partNumber = "Part number must be between 2 and 100 characters.";
    }
    if (partName.length < 2 || partName.length > 180) {
      details.partName = "Part name must be between 2 and 180 characters.";
    }
    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > 1_000_000
    ) {
      details.quantity = "Quantity must be between 1 and 1,000,000.";
    }
    if (urgency !== "normal" && urgency !== "high" && urgency !== "critical") {
      details.urgency = "Urgency must be one of: normal, high, critical.";
    }
    if ((lat !== null && lng === null) || (lat === null && lng !== null)) {
      details.location =
        "Both latitude and longitude must be provided together.";
    }
    if (lat !== null && (typeof lat !== "number" || Number.isNaN(lat) || lat < -90 || lat > 90)) {
      details.latitude = "Latitude must be between -90 and 90.";
    }
    if (lng !== null && (typeof lng !== "number" || Number.isNaN(lng) || lng < -180 || lng > 180)) {
      details.longitude = "Longitude must be between -180 and 180.";
    }
    if (description.length > 2000) {
      details.description = `Description must not exceed 2000 characters (got ${description.length}).`;
    }

    if (Object.keys(details).length > 0) {
      throw badRequest(
        "validation_error",
        "Please fix the highlighted request fields.",
        details,
      );
    }

    const result = await withTx(async (tx) => {
      const factory = await dbQueryOne<{
        id: string;
        organization_name: string;
        address: string;
        latitude: number;
        longitude: number;
      }>(
        `SELECT id, organization_name, address, latitude, longitude
         FROM factories
         WHERE user_id = $1`,
        [claims.sub],
        tx,
      );
      if (!factory) {
        throw notFound(
          "factory_not_found",
          "Factory organization profile not found.",
        );
      }

      const reqLat = lat !== null ? lat : Number(factory.latitude);
      const reqLng = lng !== null ? lng : Number(factory.longitude);
      const locationLabel =
        (body.locationLabel ?? "").trim() || factory.address;
      const normPartNumber = normalizePartNumber(partNumber);

      const { matches, identifiedPartId } = await findMatches(tx, {
        partNumber,
        partName,
        requestedQuantity: quantity as number,
        factoryLat: reqLat,
        factoryLng: reqLng,
        limit: 25,
      });

      const status = matches.length > 0 ? "matched" : "open";
      const inserted = await dbQueryOne<RequestDbRow>(
        `INSERT INTO requests (
          factory_id, part_id, part_number, normalized_part_number, part_name,
          quantity, urgency, description, image_url, location_label, latitude, longitude, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id, factory_id, part_id, part_number, part_name, quantity, urgency,
                   description, image_url, location_label, latitude, longitude, status,
                   confirmed_supplier_id, confirmed_response_id,
                   created_at, updated_at, first_response_at, confirmed_at`,
        [
          factory.id,
          identifiedPartId,
          partNumber,
          normPartNumber,
          partName,
          quantity,
          urgency,
          description,
          imageUrl,
          locationLabel,
          reqLat,
          reqLng,
          status,
        ],
        tx,
      );
      if (!inserted) {
        throw internalError("Failed to persist procurement request.");
      }

      const rec = mapRequestRow(inserted, factory.organization_name);
      rec.matchCount = matches.length;

      for (const m of matches) {
        m.requestId = rec.id;
        const matchRow = await dbQueryOne<{ id: string }>(
          `INSERT INTO supplier_matches (
            request_id, supplier_id, part_id, match_type, match_score, rank_score, distance_km, notification_status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
           RETURNING id`,
          [
            rec.id,
            m.supplierId,
            m.partId,
            m.matchType,
            m.matchConfidence,
            m.rankScore,
            m.distanceKm,
          ],
          tx,
        );
        if (!matchRow) {
          throw internalError("Failed to save supplier match results.");
        }
        m.id = matchRow.id;
      }

      return { request: rec, matches };
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
