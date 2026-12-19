import { requireAuth } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { dbQuery, dbQueryOne, withTx } from "@/lib/server/db";
import {
  badRequest,
  conflict,
  handleApiError,
  isUuid,
  jsonOk,
  notFound,
} from "@/lib/server/http";
import {
  generateSecureToken,
  sanitizeWhatsAppDigits,
} from "@/lib/server/notifications";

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

    const reqOrigin = new URL(req.url).origin;
    const cfg = getServerConfig(reqOrigin);

    const { rawToken, expiresAt, supplierName, supplierPhone, row } =
      await withTx(async (tx) => {
        const matchRow = await dbQueryOne<{
          factory_name: string;
          part_number: string;
          part_name: string;
          quantity: number;
          urgency: string;
          location_label: string;
          status: string;
          supplier_name: string;
          supplier_phone: string;
        }>(
          `SELECT
            f.organization_name AS factory_name, r.part_number, r.part_name, r.quantity,
            r.urgency, r.location_label, r.status,
            s.business_name AS supplier_name, s.phone AS supplier_phone
           FROM requests r
           JOIN factories f ON f.id = r.factory_id
           JOIN supplier_matches sm ON sm.request_id = r.id AND sm.supplier_id = $2
           JOIN suppliers s ON s.id = sm.supplier_id
           WHERE r.id = $1 AND f.user_id = $3`,
          [reqId, supplierId, claims.sub],
          tx,
        );

        if (!matchRow) {
          throw notFound(
            "match_not_found",
            "Matched supplier or request not found.",
          );
        }

        if (
          matchRow.status === "confirmed" ||
          matchRow.status === "cancelled" ||
          matchRow.status === "expired"
        ) {
          throw conflict(
            "request_closed",
            "Cannot send new supplier requests for a closed procurement request.",
          );
        }

        const { raw, hash } = generateSecureToken();
        const exp = new Date(
          Date.now() + cfg.responseTokenTtlHours * 3600 * 1000,
        );

        await dbQuery(
          `INSERT INTO supplier_response_tokens (request_id, supplier_id, token_hash, expires_at, used_at)
           VALUES ($1, $2, $3, $4, NULL)
           ON CONFLICT (request_id, supplier_id) DO UPDATE SET
             token_hash = EXCLUDED.token_hash,
             expires_at = EXCLUDED.expires_at,
             used_at = NULL,
             created_at = NOW()`,
          [reqId, supplierId, hash, exp],
          tx,
        );

        await dbQuery(
          `UPDATE supplier_matches
           SET notification_status = 'link_generated'
           WHERE request_id = $1 AND supplier_id = $2`,
          [reqId, supplierId],
          tx,
        );

        return {
          rawToken: raw,
          expiresAt: exp,
          supplierName: matchRow.supplier_name,
          supplierPhone: matchRow.supplier_phone,
          row: matchRow,
        };
      });

    const responseUrl = `${cfg.publicAppUrl}/respond/${rawToken}`;
    const message =
      `URGENT SPARE PART REQUEST (${row.urgency.toUpperCase()})\n` +
      `Factory: ${row.factory_name}\n` +
      `Part #: ${row.part_number}\n` +
      `Part: ${row.part_name}\n` +
      `Qty Needed: ${row.quantity}\n` +
      `Location: ${row.location_label}\n\n` +
      `Confirm availability & pickup quote here (expires in ${cfg.responseTokenTtlHours}h):\n` +
      `${responseUrl}`;

    const digits = sanitizeWhatsAppDigits(supplierPhone);
    const whatsappUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

    return jsonOk({
      supplierId,
      supplierName,
      whatsappUrl,
      responseUrl,
      expiresAt: expiresAt.toISOString(),
      notificationStatus: "link_generated",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
