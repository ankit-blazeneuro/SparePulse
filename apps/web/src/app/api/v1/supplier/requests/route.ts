import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import { handleApiError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);

    const res = await dbQuery<{
      request_id: string;
      factory_name: string;
      location_label: string;
      part_number: string;
      part_name: string;
      quantity: number;
      urgency: string;
      description: string;
      request_status: string;
      match_type: string;
      match_score: string;
      distance_km: string;
      notification_status: string;
      is_confirmed_for_me: boolean;
      confirmed_at: Date | null;
      created_at: Date;
      response_status: string | null;
      available_quantity: number | null;
      unit_price: string | null;
      total_price: string | null;
      pickup_time: string | null;
      remarks: string | null;
      responded_at: Date | null;
    }>(
      `SELECT
        r.id AS request_id, f.organization_name AS factory_name, r.location_label,
        r.part_number, r.part_name, r.quantity, r.urgency, r.description, r.status AS request_status,
        sm.match_type, sm.match_score, sm.distance_km, sm.notification_status,
        (r.confirmed_supplier_id IS NOT NULL AND r.confirmed_supplier_id = s.id) AS is_confirmed_for_me,
        r.confirmed_at, r.created_at,
        sr.response_status, sr.available_quantity, sr.unit_price, sr.total_price,
        sr.pickup_time, sr.remarks, sr.responded_at
       FROM supplier_matches sm
       JOIN suppliers s ON s.id = sm.supplier_id
       JOIN requests r ON r.id = sm.request_id
       JOIN factories f ON f.id = r.factory_id
       LEFT JOIN supplier_responses sr ON sr.request_id = r.id AND sr.supplier_id = s.id
       WHERE s.user_id = $1
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [claims.sub],
    );

    const requests = res.rows.map((r) => ({
      requestId: r.request_id,
      factoryName: r.factory_name,
      locationLabel: r.location_label,
      partNumber: r.part_number,
      partName: r.part_name,
      quantity: r.quantity,
      urgency: r.urgency,
      description: r.description,
      requestStatus: r.request_status,
      matchType: r.match_type,
      matchConfidence: Number(r.match_score),
      distanceKm: Number(r.distance_km),
      notificationStatus: r.notification_status,
      isConfirmedForMe: r.is_confirmed_for_me,
      confirmedAt: r.confirmed_at ? r.confirmed_at.toISOString() : null,
      createdAt: r.created_at.toISOString(),
      ...(r.response_status && r.responded_at
        ? {
            response: {
              responseStatus: r.response_status,
              availableQuantity: r.available_quantity,
              unitPrice: r.unit_price === null ? null : Number(r.unit_price),
              totalPrice: r.total_price === null ? null : Number(r.total_price),
              pickupTime: r.pickup_time ?? "",
              remarks: r.remarks ?? "",
              respondedAt: r.responded_at.toISOString(),
            },
          }
        : {}),
    }));

    return jsonOk({ requests });
  } catch (err) {
    return handleApiError(err);
  }
}
