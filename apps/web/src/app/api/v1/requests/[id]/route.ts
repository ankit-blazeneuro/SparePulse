import type { MatchType, NotificationStatus, VerificationStatus } from "@sparepulse/shared";
import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import { badRequest, handleApiError, isUuid, jsonOk } from "@/lib/server/http";
import { estimatedTravelKm } from "@/lib/server/matching";
import { fetchOwnedRequest } from "@/lib/server/requests";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const { id: reqId } = await context.params;
    if (!isUuid(reqId)) {
      throw badRequest(
        "invalid_request_id",
        "Request ID must be a valid UUID.",
      );
    }

    const requestRecord = await fetchOwnedRequest(reqId, claims.sub);

    const res = await dbQuery<{
      id: string;
      request_id: string;
      supplier_id: string;
      supplier_name: string;
      supplier_phone: string;
      supplier_address: string;
      part_id: string;
      matching_part_number: string;
      matching_part_name: string;
      manufacturer: string;
      match_type: MatchType;
      match_score: string;
      rank_score: string;
      available_quantity: number;
      unit_price: string;
      currency: string;
      distance_km: string;
      reliability_score: string;
      verification_status: VerificationStatus;
      notification_status: NotificationStatus;
    }>(
      `SELECT
        sm.id, sm.request_id, sm.supplier_id, s.business_name AS supplier_name,
        s.phone AS supplier_phone, s.address AS supplier_address,
        COALESCE(sm.part_id::text, '') AS part_id,
        COALESCE(p.part_number, '') AS matching_part_number,
        COALESCE(p.name, '') AS matching_part_name,
        COALESCE(p.manufacturer, '') AS manufacturer,
        sm.match_type, sm.match_score, sm.rank_score,
        COALESCE(si.quantity_available, 0) AS available_quantity,
        COALESCE(si.unit_price, 0) AS unit_price,
        COALESCE(si.currency, 'INR') AS currency,
        sm.distance_km, s.reliability_score, s.verification_status, sm.notification_status
       FROM supplier_matches sm
       JOIN suppliers s ON s.id = sm.supplier_id
       LEFT JOIN parts p ON p.id = sm.part_id
       LEFT JOIN supplier_inventory si ON si.supplier_id = sm.supplier_id AND si.part_id = sm.part_id
       WHERE sm.request_id = $1
       ORDER BY sm.rank_score DESC, sm.distance_km ASC`,
      [reqId],
    );

    const matches = res.rows.map((r) => {
      const distKm = Number(r.distance_km);
      return {
        id: r.id,
        requestId: r.request_id,
        supplierId: r.supplier_id,
        supplierName: r.supplier_name,
        supplierPhone: r.supplier_phone,
        supplierAddress: r.supplier_address,
        partId: r.part_id,
        matchingPartNumber: r.matching_part_number,
        matchingPartName: r.matching_part_name,
        manufacturer: r.manufacturer,
        matchType: r.match_type,
        matchConfidence: Number(r.match_score),
        isFuzzyWarning: r.match_type === "fuzzy",
        rankScore: Number(r.rank_score),
        availableQuantity: r.available_quantity,
        unitPrice: Number(r.unit_price),
        currency: r.currency,
        distanceKm: distKm,
        estimatedTravelKm: estimatedTravelKm(distKm),
        reliabilityScore: Number(r.reliability_score),
        verificationStatus: r.verification_status,
        notificationStatus: r.notification_status,
      };
    });

    requestRecord.matchCount = matches.length;

    return jsonOk({
      request: requestRecord,
      matches,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
