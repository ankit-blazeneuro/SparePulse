import type { ResponseStatus } from "@sparepulse/shared";
import { dbQuery, dbQueryOne, type DBClient } from "./db";
import { badRequest } from "./http";

export interface SubmitResponseInput {
  responseStatus?: string;
  availableQuantity?: number | null;
  unitPrice?: number | null;
  totalPrice?: number | null;
  pickupTime?: string;
  remarks?: string;
}

export interface SubmittedResponsePayload {
  responseStatus: ResponseStatus;
  availableQuantity: number | null;
  unitPrice: number | null;
  totalPrice: number | null;
  pickupTime: string;
  remarks: string;
  respondedAt: string;
}

export function validateAndNormalizeResponseInput(input: SubmitResponseInput): {
  responseStatus: ResponseStatus;
  availableQuantity: number | null;
  unitPrice: number | null;
  totalPrice: number | null;
  pickupTime: string;
  remarks: string;
} {
  const responseStatus = (input.responseStatus ?? "").trim().toLowerCase();
  const pickupTime = (input.pickupTime ?? "").trim();
  const remarks = (input.remarks ?? "").trim();
  const details: Record<string, string> = {};

  if (responseStatus !== "available" && responseStatus !== "unavailable") {
    details.responseStatus = "Response status must be available or unavailable.";
    throw badRequest("validation_error", "Please fix response fields.", details);
  }

  if (responseStatus === "available") {
    if (
      input.availableQuantity === undefined ||
      input.availableQuantity === null ||
      !Number.isInteger(input.availableQuantity) ||
      input.availableQuantity <= 0
    ) {
      details.availableQuantity = "Available quantity must be at least 1.";
    }
    if (
      input.unitPrice === undefined ||
      input.unitPrice === null ||
      typeof input.unitPrice !== "number" ||
      Number.isNaN(input.unitPrice) ||
      input.unitPrice < 0
    ) {
      details.unitPrice = "Unit price must be 0 or greater.";
    }
    if (
      input.totalPrice !== undefined &&
      input.totalPrice !== null &&
      (typeof input.totalPrice !== "number" ||
        Number.isNaN(input.totalPrice) ||
        input.totalPrice < 0)
    ) {
      details.totalPrice = "Total price cannot be negative.";
    }
    if (pickupTime.length < 2 || pickupTime.length > 120) {
      details.pickupTime =
        "Pickup readiness time is required (2 to 120 characters).";
    }
  }

  if (remarks.length > 1000) {
    details.remarks = "Remarks must not exceed 1000 characters.";
  }

  if (Object.keys(details).length > 0) {
    throw badRequest("validation_error", "Please fix response fields.", details);
  }

  return {
    responseStatus: responseStatus as ResponseStatus,
    availableQuantity:
      responseStatus === "available" ? (input.availableQuantity ?? null) : null,
    unitPrice: responseStatus === "available" ? (input.unitPrice ?? null) : null,
    totalPrice:
      responseStatus === "available" ? (input.totalPrice ?? null) : null,
    pickupTime: responseStatus === "available" ? pickupTime : "",
    remarks,
  };
}

export async function persistResponseTx(
  client: DBClient,
  requestId: string,
  supplierId: string,
  requestedQty: number,
  input: ReturnType<typeof validateAndNormalizeResponseInput>,
): Promise<SubmittedResponsePayload> {
  let totalPrice: number | null = null;
  if (input.responseStatus === "available") {
    const availQty = input.availableQuantity ?? 0;
    const unitPrice = input.unitPrice ?? 0;
    const billQty = availQty < requestedQty ? availQty : requestedQty;
    if (input.totalPrice !== null) {
      totalPrice = Math.round(input.totalPrice * 100) / 100;
    } else {
      totalPrice = Math.round(unitPrice * billQty * 100) / 100;
    }
  }

  const row = await dbQueryOne<{
    response_status: ResponseStatus;
    available_quantity: number | null;
    unit_price: string | null;
    total_price: string | null;
    pickup_time: string;
    remarks: string;
    responded_at: Date;
  }>(
    `INSERT INTO supplier_responses (
      request_id, supplier_id, response_status, available_quantity,
      unit_price, total_price, pickup_time, remarks, responded_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (request_id, supplier_id) DO UPDATE SET
      response_status = EXCLUDED.response_status,
      available_quantity = EXCLUDED.available_quantity,
      unit_price = EXCLUDED.unit_price,
      total_price = EXCLUDED.total_price,
      pickup_time = EXCLUDED.pickup_time,
      remarks = EXCLUDED.remarks,
      responded_at = NOW()
     RETURNING response_status, available_quantity, unit_price, total_price, pickup_time, remarks, responded_at`,
    [
      requestId,
      supplierId,
      input.responseStatus,
      input.availableQuantity,
      input.unitPrice,
      totalPrice,
      input.pickupTime,
      input.remarks,
    ],
    client,
  );

  if (!row) {
    throw new Error("Failed to save supplier response.");
  }

  await dbQuery(
    `UPDATE requests
     SET first_response_at = COALESCE(first_response_at, NOW()),
         status = CASE WHEN status IN ('open', 'matched') THEN 'responded' ELSE status END,
         updated_at = NOW()
     WHERE id = $1`,
    [requestId],
    client,
  );

  return {
    responseStatus: row.response_status,
    availableQuantity: row.available_quantity,
    unitPrice: row.unit_price === null ? null : Number(row.unit_price),
    totalPrice: row.total_price === null ? null : Number(row.total_price),
    pickupTime: row.pickup_time,
    remarks: row.remarks,
    respondedAt: row.responded_at.toISOString(),
  };
}
