import { requireAuth } from "@/lib/server/auth";
import { dbQuery, dbQueryOne } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  isUuid,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";

interface PatchInventoryInput {
  quantityAvailable?: number | null;
  unitPrice?: number | null;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);
    const { id: invId } = await context.params;
    if (!isUuid(invId)) {
      throw badRequest("invalid_id", "Inventory ID must be a valid UUID.");
    }

    const body = await parseJsonBody<PatchInventoryInput>(req);
    const quantityAvailable = body.quantityAvailable ?? null;
    const unitPrice = body.unitPrice ?? null;

    if (
      quantityAvailable !== null &&
      (typeof quantityAvailable !== "number" ||
        !Number.isInteger(quantityAvailable) ||
        quantityAvailable < 0)
    ) {
      throw badRequest("validation_error", "Quantity cannot be negative.");
    }
    if (
      unitPrice !== null &&
      (typeof unitPrice !== "number" ||
        Number.isNaN(unitPrice) ||
        unitPrice < 0)
    ) {
      throw badRequest("validation_error", "Unit price cannot be negative.");
    }

    const row = await dbQueryOne<{
      id: string;
      supplier_id: string;
      part_id: string;
      part_number: string;
      part_name: string;
      manufacturer: string;
      category: string;
      quantity_available: number;
      unit_price: string;
      currency: string;
      updated_at: Date;
    }>(
      `UPDATE supplier_inventory si
       SET quantity_available = COALESCE($3, si.quantity_available),
           unit_price = COALESCE($4, si.unit_price),
           updated_at = NOW()
       FROM suppliers s, parts p
       WHERE si.id = $1
         AND si.supplier_id = s.id
         AND s.user_id = $2
         AND p.id = si.part_id
       RETURNING si.id, si.supplier_id, si.part_id, p.part_number, p.name AS part_name,
                 p.manufacturer, p.category, si.quantity_available, si.unit_price,
                 si.currency, si.updated_at`,
      [invId, claims.sub, quantityAvailable, unitPrice],
    );

    if (!row) {
      throw notFound("inventory_not_found", "Inventory item not found.");
    }

    return jsonOk({
      item: {
        id: row.id,
        supplierId: row.supplier_id,
        partId: row.part_id,
        partNumber: row.part_number,
        partName: row.part_name,
        manufacturer: row.manufacturer,
        category: row.category,
        quantityAvailable: row.quantity_available,
        unitPrice: Number(row.unit_price),
        currency: row.currency,
        updatedAt: row.updated_at.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);
    const { id: invId } = await context.params;
    if (!isUuid(invId)) {
      throw badRequest("invalid_id", "Inventory ID must be a valid UUID.");
    }

    const res = await dbQuery(
      `DELETE FROM supplier_inventory si
       USING suppliers s
       WHERE si.id = $1 AND si.supplier_id = s.id AND s.user_id = $2`,
      [invId, claims.sub],
    );

    if (!res.rowCount) {
      throw notFound("inventory_not_found", "Inventory item not found.");
    }

    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
