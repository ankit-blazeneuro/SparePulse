import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import {
  badRequest,
  conflict,
  handleApiError,
  isUuid,
  jsonOk,
} from "@/lib/server/http";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const { id: reqId } = await context.params;
    if (!isUuid(reqId)) {
      throw badRequest("invalid_request_id", "Invalid request ID.");
    }

    const res = await dbQuery(
      `UPDATE requests r
       SET status = 'cancelled', updated_at = NOW()
       FROM factories f
       WHERE r.id = $1 AND r.factory_id = f.id AND f.user_id = $2
         AND r.status IN ('open', 'matched', 'responded')`,
      [reqId, claims.sub],
    );

    if (!res.rowCount) {
      throw conflict("cannot_cancel", "Request not found or already closed.");
    }

    return jsonOk({ status: "cancelled" });
  } catch (err) {
    return handleApiError(err);
  }
}
