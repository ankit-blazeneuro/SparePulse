import { requireAuth } from "@/lib/server/auth";
import { dbQuery, dbQueryOne, withTx } from "@/lib/server/db";
import {
  badRequest,
  conflict,
  handleApiError,
  internalError,
  isUuid,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";
import { mapRequestRow, type RequestDbRow } from "@/lib/server/requests";

interface ConfirmInput {
  supplierId?: string;
}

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

    const body = await parseJsonBody<ConfirmInput>(req);
    const supplierId = (body.supplierId ?? "").trim();
    if (!isUuid(supplierId)) {
      throw badRequest("invalid_supplier_id", "A valid supplierId is required.");
    }

    const rec = await withTx(async (tx) => {
      const locked = await dbQueryOne<{
        status: string;
        quantity: number;
        confirmed_at: Date | null;
      }>(
        `SELECT r.status, r.quantity, r.confirmed_at
         FROM requests r
         JOIN factories f ON f.id = r.factory_id
         WHERE r.id = $1 AND f.user_id = $2
         FOR UPDATE OF r`,
        [reqId, claims.sub],
        tx,
      );

      if (!locked) {
        throw notFound("request_not_found", "Procurement request not found.");
      }
      if (locked.confirmed_at !== null || locked.status === "confirmed") {
        throw conflict(
          "already_confirmed",
          "A supplier has already been confirmed for this request.",
        );
      }
      if (locked.status === "cancelled" || locked.status === "expired") {
        throw conflict(
          "request_closed",
          "Cannot confirm a cancelled or expired request.",
        );
      }

      const respRow = await dbQueryOne<{
        id: string;
        response_status: string;
        part_id: string | null;
      }>(
        `SELECT sr.id, sr.response_status, sm.part_id
         FROM supplier_responses sr
         JOIN supplier_matches sm ON sm.request_id = sr.request_id AND sm.supplier_id = sr.supplier_id
         WHERE sr.request_id = $1 AND sr.supplier_id = $2`,
        [reqId, supplierId],
        tx,
      );

      if (!respRow) {
        throw badRequest(
          "no_supplier_response",
          "Cannot confirm a supplier who has not responded yet.",
        );
      }
      if (respRow.response_status !== "available") {
        throw badRequest(
          "supplier_unavailable",
          "Selected supplier marked this part as unavailable.",
        );
      }

      const updated = await dbQueryOne<RequestDbRow>(
        `UPDATE requests
         SET status = 'confirmed',
             confirmed_supplier_id = $2,
             confirmed_response_id = $3,
             confirmed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, factory_id, part_id, part_number, part_name, quantity, urgency,
                   description, image_url, location_label, latitude, longitude, status,
                   confirmed_supplier_id, confirmed_response_id,
                   created_at, updated_at, first_response_at, confirmed_at`,
        [reqId, supplierId, respRow.id],
        tx,
      );
      if (!updated) {
        throw internalError("Failed to record confirmation.");
      }

      if (respRow.part_id) {
        await dbQuery(
          `UPDATE supplier_inventory
           SET quantity_available = GREATEST(0, quantity_available - $3),
               updated_at = NOW()
           WHERE supplier_id = $1 AND part_id = $2`,
          [supplierId, respRow.part_id, locked.quantity],
          tx,
        );
      }

      return mapRequestRow(updated);
    });

    return jsonOk({ request: rec });
  } catch (err) {
    return handleApiError(err);
  }
}
