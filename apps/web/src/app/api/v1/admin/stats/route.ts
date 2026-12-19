import { requireAuth } from "@/lib/server/auth";
import { dbQueryOne } from "@/lib/server/db";
import { handleApiError, internalError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    requireAuth(req, ["admin"]);

    const row = await dbQueryOne<{
      total_factories: number;
      total_suppliers: number;
      verified_suppliers: number;
      pending_suppliers: number;
      total_requests: number;
      confirmed_requests: number;
      open_reports: number;
    }>(
      `SELECT
        (SELECT COUNT(*)::int FROM factories) AS total_factories,
        (SELECT COUNT(*)::int FROM suppliers) AS total_suppliers,
        (SELECT COUNT(*)::int FROM suppliers WHERE verification_status = 'verified') AS verified_suppliers,
        (SELECT COUNT(*)::int FROM suppliers WHERE verification_status = 'pending') AS pending_suppliers,
        (SELECT COUNT(*)::int FROM requests) AS total_requests,
        (SELECT COUNT(*)::int FROM requests WHERE status = 'confirmed') AS confirmed_requests,
        (SELECT COUNT(*)::int FROM reports WHERE status IN ('open', 'reviewing')) AS open_reports`,
    );

    if (!row) {
      throw internalError("Failed to fetch platform statistics.");
    }

    return jsonOk({
      stats: {
        totalFactories: row.total_factories,
        totalSuppliers: row.total_suppliers,
        verifiedSuppliers: row.verified_suppliers,
        pendingSuppliers: row.pending_suppliers,
        totalRequests: row.total_requests,
        confirmedRequests: row.confirmed_requests,
        openReports: row.open_reports,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
