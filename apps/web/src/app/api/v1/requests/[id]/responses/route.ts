import type {
  LiveMatchResponseItem,
  LiveResponseSummary,
  MatchType,
  NotificationStatus,
  ResponseStatus,
} from "@sparepulse/shared";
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
      match_id: string;
      supplier_id: string;
      supplier_name: string;
      supplier_phone: string;
      supplier_address: string;
      matching_part_number: string;
      matching_part_name: string;
      match_type: MatchType;
      match_score: string;
      rank_score: string;
      inventory_quantity: number;
      reference_unit_price: string;
      currency: string;
      distance_km: string;
      reliability_score: string;
      notification_status: NotificationStatus;
      response_status: ResponseStatus | null;
      available_quantity: number | null;
      unit_price: string | null;
      total_price: string | null;
      pickup_time: string | null;
      remarks: string | null;
      responded_at: Date | null;
    }>(
      `SELECT
        sm.id AS match_id, sm.supplier_id, s.business_name AS supplier_name,
        s.phone AS supplier_phone, s.address AS supplier_address,
        COALESCE(p.part_number, '') AS matching_part_number,
        COALESCE(p.name, '') AS matching_part_name,
        sm.match_type, sm.match_score, sm.rank_score,
        COALESCE(si.quantity_available, 0) AS inventory_quantity,
        COALESCE(si.unit_price, 0) AS reference_unit_price,
        COALESCE(si.currency, 'INR') AS currency,
        sm.distance_km, s.reliability_score, sm.notification_status,
        sr.response_status, sr.available_quantity, sr.unit_price, sr.total_price,
        sr.pickup_time, sr.remarks, sr.responded_at
       FROM supplier_matches sm
       JOIN suppliers s ON s.id = sm.supplier_id
       LEFT JOIN parts p ON p.id = sm.part_id
       LEFT JOIN supplier_inventory si ON si.supplier_id = sm.supplier_id AND si.part_id = sm.part_id
       LEFT JOIN supplier_responses sr ON sr.request_id = sm.request_id AND sr.supplier_id = sm.supplier_id
       WHERE sm.request_id = $1
       ORDER BY
         CASE WHEN sr.response_status = 'available' THEN 0
              WHEN sr.response_status IS NULL THEN 1
              ELSE 2 END,
         sm.rank_score DESC,
         sm.distance_km ASC`,
      [reqId],
    );

    const summary: LiveResponseSummary = {
      totalMatches: 0,
      suppliersContacted: 0,
      responsesReceived: 0,
      availableSuppliers: 0,
      unavailableSuppliers: 0,
      pendingResponses: 0,
    };

    const items: LiveMatchResponseItem[] = res.rows.map((r) => {
      const distKm = Number(r.distance_km);
      const contacted =
        r.notification_status === "link_generated" ||
        r.notification_status === "shared" ||
        r.response_status !== null;

      summary.totalMatches += 1;
      if (contacted) summary.suppliersContacted += 1;
      if (r.response_status !== null) {
        summary.responsesReceived += 1;
        if (r.response_status === "available") {
          summary.availableSuppliers += 1;
        } else {
          summary.unavailableSuppliers += 1;
        }
      } else if (
        r.notification_status === "link_generated" ||
        r.notification_status === "shared"
      ) {
        summary.pendingResponses += 1;
      }

      return {
        matchId: r.match_id,
        supplierId: r.supplier_id,
        supplierName: r.supplier_name,
        supplierPhone: r.supplier_phone,
        supplierAddress: r.supplier_address,
        matchingPartNumber: r.matching_part_number,
        matchingPartName: r.matching_part_name,
        matchType: r.match_type,
        matchConfidence: Number(r.match_score),
        isFuzzyWarning: r.match_type === "fuzzy",
        rankScore: Number(r.rank_score),
        inventoryQuantity: r.inventory_quantity,
        referenceUnitPrice: Number(r.reference_unit_price),
        currency: r.currency,
        distanceKm: distKm,
        estimatedTravelKm: estimatedTravelKm(distKm),
        reliabilityScore: Number(r.reliability_score),
        notificationStatus: r.notification_status,
        responseStatus: r.response_status,
        availableQuantity: r.available_quantity,
        unitPrice: r.unit_price === null ? null : Number(r.unit_price),
        totalPrice: r.total_price === null ? null : Number(r.total_price),
        pickupTime: r.pickup_time,
        remarks: r.remarks,
        respondedAt: r.responded_at ? r.responded_at.toISOString() : null,
        isConfirmed:
          requestRecord.confirmedSupplierId !== null &&
          requestRecord.confirmedSupplierId !== undefined &&
          requestRecord.confirmedSupplierId === r.supplier_id,
      };
    });

    requestRecord.matchCount = summary.totalMatches;
    requestRecord.responseCount = summary.responsesReceived;

    return jsonOk({
      request: requestRecord,
      summary,
      items,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
