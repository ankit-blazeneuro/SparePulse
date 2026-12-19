import { requireAuth } from "@/lib/server/auth";
import { dbQueryOne } from "@/lib/server/db";
import { handleApiError, internalError, jsonOk, notFound } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);

    const factory = await dbQueryOne<{
      id: string;
      downtime_cost_per_hour: string | null;
      baseline_manual_sourcing_hours: string;
    }>(
      `SELECT id, downtime_cost_per_hour, baseline_manual_sourcing_hours
       FROM factories
       WHERE user_id = $1`,
      [claims.sub],
    );
    if (!factory) {
      throw notFound("factory_not_found", "Factory profile not found.");
    }

    const downtimeCostPerHour =
      factory.downtime_cost_per_hour === null
        ? null
        : Number(factory.downtime_cost_per_hour);
    const baselineHours = Number(factory.baseline_manual_sourcing_hours);

    const row = await dbQueryOne<{
      total_requests: number;
      avg_first_resp_sec: number | null;
      contacted: number;
      responded: number;
      avg_dist_km: number | null;
      fulfilled: number;
      avg_confirm_hours: number | null;
    }>(
      `SELECT
        COUNT(DISTINCT r.id)::int AS total_requests,
        AVG(EXTRACT(EPOCH FROM (r.first_response_at - r.created_at))) FILTER (WHERE r.first_response_at IS NOT NULL)::float8 AS avg_first_resp_sec,
        COUNT(DISTINCT CASE WHEN sm.notification_status IN ('link_generated', 'shared') OR sr.id IS NOT NULL THEN sm.id END)::int AS contacted,
        COUNT(DISTINCT sr.id)::int AS responded,
        AVG(sm.distance_km) FILTER (WHERE sm.id IS NOT NULL)::float8 AS avg_dist_km,
        COUNT(DISTINCT r.id) FILTER (WHERE r.status = 'confirmed')::int AS fulfilled,
        (AVG(EXTRACT(EPOCH FROM (r.confirmed_at - r.created_at)) / 3600.0) FILTER (WHERE r.confirmed_at IS NOT NULL))::float8 AS avg_confirm_hours
       FROM requests r
       LEFT JOIN supplier_matches sm ON sm.request_id = r.id
       LEFT JOIN supplier_responses sr ON sr.request_id = r.id AND sr.supplier_id = sm.supplier_id
       WHERE r.factory_id = $1`,
      [factory.id],
    );
    if (!row) {
      throw internalError("Failed to calculate factory analytics.");
    }

    const supplierResponseRate =
      row.contacted > 0
        ? Math.round((row.responded / row.contacted) * 10000) / 100
        : 0;

    let estimatedDowntimeSavedHours: number | null = null;
    let estimatedDowntimeSavedAmount: number | null = null;
    if (
      downtimeCostPerHour !== null &&
      downtimeCostPerHour > 0 &&
      row.fulfilled > 0 &&
      row.avg_confirm_hours !== null
    ) {
      const savedPerReq = Math.max(0, baselineHours - row.avg_confirm_hours);
      estimatedDowntimeSavedHours =
        Math.round(savedPerReq * row.fulfilled * 100) / 100;
      estimatedDowntimeSavedAmount =
        Math.round(estimatedDowntimeSavedHours * downtimeCostPerHour * 100) /
        100;
    }

    return jsonOk({
      analytics: {
        totalRequests: row.total_requests,
        avgTimeToFirstResponseSeconds: row.avg_first_resp_sec,
        totalSuppliersContacted: row.contacted,
        totalResponsesReceived: row.responded,
        supplierResponseRate,
        avgSupplierDistanceKm: row.avg_dist_km,
        requestsFulfilled: row.fulfilled,
        downtimeCostPerHour,
        baselineManualSourcingHours: baselineHours,
        estimatedDowntimeSavedHours,
        estimatedDowntimeSavedAmount,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
