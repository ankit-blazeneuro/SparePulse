import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  isUuid,
  jsonOk,
  notFound,
} from "@/lib/server/http";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; supplierId: string }> },
) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const { id: reqId, supplierId } = await context.params;
    if (!isUuid(reqId)) {
      throw badRequest("invalid_request_id", "Invalid request ID.");
    }
    if (!isUuid(supplierId)) {
      throw badRequest("invalid_supplier_id", "Invalid supplier ID.");
    }

    const res = await dbQuery(
      `UPDATE supplier_matches sm
       SET notification_status = 'shared'
       FROM requests r
       JOIN factories f ON f.id = r.factory_id
       WHERE sm.request_id = r.id
         AND sm.request_id = $1
         AND sm.supplier_id = $2
         AND f.user_id = $3`,
      [reqId, supplierId, claims.sub],
    );

    if (!res.rowCount) {
      throw notFound(
        "match_not_found",
        "Matched supplier or request not found.",
      );
    }

    return jsonOk({ notificationStatus: "shared" });
  } catch (err) {
    return handleApiError(err);
  }
}
