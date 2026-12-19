import { requireAuth } from "@/lib/server/auth";
import { dbQuery, dbQueryOne, withTx } from "@/lib/server/db";
import {
  badRequest,
  conflict,
  handleApiError,
  isUuid,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";
import {
  persistResponseTx,
  validateAndNormalizeResponseInput,
  type SubmitResponseInput,
} from "@/lib/server/responses";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);
    const { id: reqId } = await context.params;
    if (!isUuid(reqId)) {
      throw badRequest("invalid_request_id", "Invalid request ID.");
    }

    const body = await parseJsonBody<SubmitResponseInput>(req);
    const normalized = validateAndNormalizeResponseInput(body);

    const submitted = await withTx(async (tx) => {
      const matchRow = await dbQueryOne<{
        supplier_id: string;
        status: string;
        quantity: number;
      }>(
        `SELECT s.id AS supplier_id, r.status, r.quantity
         FROM supplier_matches sm
         JOIN suppliers s ON s.id = sm.supplier_id
         JOIN requests r ON r.id = sm.request_id
         WHERE sm.request_id = $1 AND s.user_id = $2
         FOR UPDATE OF r`,
        [reqId, claims.sub],
        tx,
      );

      if (!matchRow) {
        throw notFound(
          "match_not_found",
          "Matched request not found for your account.",
        );
      }
      if (
        matchRow.status === "confirmed" ||
        matchRow.status === "cancelled" ||
        matchRow.status === "expired"
      ) {
        throw conflict(
          "request_closed",
          "This procurement request is already closed.",
        );
      }

      const resp = await persistResponseTx(
        tx,
        reqId,
        matchRow.supplier_id,
        matchRow.quantity,
        normalized,
      );

      await dbQuery(
        `UPDATE supplier_response_tokens SET used_at = NOW()
         WHERE request_id = $1 AND supplier_id = $2 AND used_at IS NULL`,
        [reqId, matchRow.supplier_id],
        tx,
      );

      return resp;
    });

    return jsonOk({ response: submitted });
  } catch (err) {
    return handleApiError(err);
  }
}
