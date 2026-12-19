import { dbQuery, dbQueryOne, withTx } from "@/lib/server/db";
import {
  conflict,
  handleApiError,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";
import { hashToken } from "@/lib/server/notifications";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  persistResponseTx,
  validateAndNormalizeResponseInput,
  type SubmitResponseInput,
} from "@/lib/server/responses";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    enforceRateLimit(req, "public_respond_get", 30);
    const { token } = await context.params;
    const rawToken = token.trim();
    if (rawToken.length < 16) {
      throw notFound("invalid_token", "This response link is invalid.");
    }

    const tokenHash = hashToken(rawToken);
    const row = await dbQueryOne<{
      request_id: string;
      supplier_id: string;
      expires_at: Date;
      used_at: Date | null;
      factory_name: string;
      part_number: string;
      part_name: string;
      quantity: number;
      urgency: string;
      description: string;
      image_url: string | null;
      location_label: string;
      request_status: string;
      confirmed_supplier_id: string | null;
      confirmed_at: Date | null;
      supplier_name: string;
    }>(
      `SELECT
        srt.request_id, srt.supplier_id, srt.expires_at, srt.used_at,
        f.organization_name AS factory_name, r.part_number, r.part_name, r.quantity, r.urgency,
        r.description, r.image_url, r.location_label, r.status AS request_status,
        r.confirmed_supplier_id, r.confirmed_at, s.business_name AS supplier_name
       FROM supplier_response_tokens srt
       JOIN requests r ON r.id = srt.request_id
       JOIN factories f ON f.id = r.factory_id
       JOIN suppliers s ON s.id = srt.supplier_id
       WHERE srt.token_hash = $1`,
      [tokenHash],
    );

    if (!row) {
      throw notFound("token_not_found", "Response link not found or revoked.");
    }

    const existingResp = await dbQueryOne<{
      response_status: string;
      available_quantity: number | null;
      unit_price: string | null;
      total_price: string | null;
      pickup_time: string;
      remarks: string;
      responded_at: Date;
    }>(
      `SELECT response_status, available_quantity, unit_price, total_price, pickup_time, remarks, responded_at
       FROM supplier_responses
       WHERE request_id = $1 AND supplier_id = $2`,
      [row.request_id, row.supplier_id],
    );

    const submittedResponse = existingResp
      ? {
          responseStatus: existingResp.response_status,
          availableQuantity: existingResp.available_quantity,
          unitPrice:
            existingResp.unit_price === null
              ? null
              : Number(existingResp.unit_price),
          totalPrice:
            existingResp.total_price === null
              ? null
              : Number(existingResp.total_price),
          pickupTime: existingResp.pickup_time,
          remarks: existingResp.remarks,
          respondedAt: existingResp.responded_at.toISOString(),
        }
      : null;

    return jsonOk({
      summary: {
        factoryName: row.factory_name,
        partNumber: row.part_number,
        partName: row.part_name,
        quantity: row.quantity,
        urgency: row.urgency,
        description: row.description,
        imageUrl: row.image_url,
        locationLabel: row.location_label,
        requestStatus: row.request_status,
        supplierName: row.supplier_name,
        expiresAt: row.expires_at.toISOString(),
        expired: Date.now() > row.expires_at.getTime(),
        alreadyResponded: row.used_at !== null || submittedResponse !== null,
        isConfirmedForMe:
          row.confirmed_supplier_id !== null &&
          row.confirmed_supplier_id === row.supplier_id,
        confirmedAt: row.confirmed_at ? row.confirmed_at.toISOString() : null,
        submittedResponse,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    enforceRateLimit(req, "public_respond_post", 30);
    const { token } = await context.params;
    const rawToken = token.trim();
    if (rawToken.length < 16) {
      throw notFound("invalid_token", "This response link is invalid.");
    }

    const body = await parseJsonBody<SubmitResponseInput>(req);
    const normalized = validateAndNormalizeResponseInput(body);
    const tokenHash = hashToken(rawToken);

    const submitted = await withTx(async (tx) => {
      const locked = await dbQueryOne<{
        id: string;
        request_id: string;
        supplier_id: string;
        expires_at: Date;
        used_at: Date | null;
        status: string;
        quantity: number;
      }>(
        `SELECT srt.id, srt.request_id, srt.supplier_id, srt.expires_at, srt.used_at, r.status, r.quantity
         FROM supplier_response_tokens srt
         JOIN requests r ON r.id = srt.request_id
         WHERE srt.token_hash = $1
         FOR UPDATE OF srt`,
        [tokenHash],
        tx,
      );

      if (!locked) {
        throw notFound("token_not_found", "Response link not found.");
      }
      if (locked.used_at !== null) {
        throw conflict(
          "token_already_used",
          "A response has already been submitted with this link.",
        );
      }
      if (Date.now() > locked.expires_at.getTime()) {
        throw conflict("token_expired", "This response link has expired.");
      }
      if (
        locked.status === "confirmed" ||
        locked.status === "cancelled" ||
        locked.status === "expired"
      ) {
        throw conflict(
          "request_closed",
          "This procurement request is already closed.",
        );
      }

      const resp = await persistResponseTx(
        tx,
        locked.request_id,
        locked.supplier_id,
        locked.quantity,
        normalized,
      );

      await dbQuery(
        `UPDATE supplier_response_tokens SET used_at = NOW() WHERE id = $1`,
        [locked.id],
        tx,
      );

      return resp;
    });

    return jsonOk({ response: submitted });
  } catch (err) {
    return handleApiError(err);
  }
}
