import { requireAuth } from "@/lib/server/auth";
import { dbQuery, dbQueryOne, withTx } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  internalError,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";
import { normalizePartNumber } from "@/lib/server/parts";

export const dynamic = "force-dynamic";

interface InventoryRow {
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
  equivalent_parts?: string[];
  updated_at: Date;
}

function mapInventoryRow(r: InventoryRow) {
  return {
    id: r.id,
    supplierId: r.supplier_id,
    partId: r.part_id,
    partNumber: r.part_number,
    partName: r.part_name,
    manufacturer: r.manufacturer,
    category: r.category,
    quantityAvailable: r.quantity_available,
    unitPrice: Number(r.unit_price),
    currency: r.currency,
    ...(r.equivalent_parts ? { equivalentParts: r.equivalent_parts } : {}),
    updatedAt: r.updated_at.toISOString(),
  };
}

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);

    const res = await dbQuery<InventoryRow>(
      `SELECT
        si.id, si.supplier_id, si.part_id, p.part_number, p.name AS part_name,
        p.manufacturer, p.category, si.quantity_available, si.unit_price, si.currency,
        si.updated_at,
        COALESCE(ARRAY(
          SELECT ep.part_number
          FROM part_equivalents pe
          JOIN parts ep ON ep.id = pe.equivalent_part_id
          WHERE pe.original_part_id = p.id
          ORDER BY ep.part_number ASC
        ), ARRAY[]::TEXT[]) AS equivalent_parts
       FROM supplier_inventory si
       JOIN suppliers s ON s.id = si.supplier_id
       JOIN parts p ON p.id = si.part_id
       WHERE s.user_id = $1
       ORDER BY si.updated_at DESC`,
      [claims.sub],
    );

    return jsonOk({
      inventory: res.rows.map(mapInventoryRow),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

interface UpsertInventoryInput {
  partId?: string;
  partNumber?: string;
  partName?: string;
  manufacturer?: string;
  category?: string;
  equivalentPartNumber?: string;
  quantityAvailable?: number;
  unitPrice?: number;
  currency?: string;
}

export async function POST(req: Request) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);
    const body = await parseJsonBody<UpsertInventoryInput>(req);

    const partIdInput = (body.partId ?? "").trim();
    const partNumber = (body.partNumber ?? "").trim();
    const partName = (body.partName ?? "").trim();
    const manufacturer = (body.manufacturer ?? "").trim();
    const category = (body.category ?? "").trim();
    const equivalentPartNumber = (body.equivalentPartNumber ?? "").trim();
    const currency = ((body.currency ?? "").trim() || "INR").toUpperCase();
    const quantityAvailable = body.quantityAvailable;
    const unitPrice = body.unitPrice;

    const details: Record<string, string> = {};
    if (!partIdInput && (partNumber.length < 2 || partName.length < 2)) {
      details.partNumber =
        "Provide an existing partId or both partNumber and partName.";
    }
    if (
      typeof quantityAvailable !== "number" ||
      !Number.isInteger(quantityAvailable) ||
      quantityAvailable < 0
    ) {
      details.quantityAvailable = "Quantity available cannot be negative.";
    }
    if (
      typeof unitPrice !== "number" ||
      Number.isNaN(unitPrice) ||
      unitPrice < 0
    ) {
      details.unitPrice = "Unit price cannot be negative.";
    }
    if (currency.length !== 3) {
      details.currency = "Currency must be a 3-letter ISO code.";
    }

    if (Object.keys(details).length > 0) {
      throw badRequest("validation_error", "Invalid inventory item.", details);
    }

    const item = await withTx(async (tx) => {
      const sup = await dbQueryOne<{ id: string }>(
        `SELECT id FROM suppliers WHERE user_id = $1`,
        [claims.sub],
        tx,
      );
      if (!sup) {
        throw notFound("supplier_not_found", "Supplier profile not found.");
      }

      let partId = partIdInput;
      if (!partId) {
        const norm = normalizePartNumber(partNumber);
        const existingPart = await dbQueryOne<{ id: string }>(
          `SELECT id FROM parts
           WHERE LOWER(part_number) = LOWER($1) OR normalized_part_number = $2
           LIMIT 1`,
          [partNumber, norm],
          tx,
        );
        if (existingPart) {
          partId = existingPart.id;
        } else {
          const insertedPart = await dbQueryOne<{ id: string }>(
            `INSERT INTO parts (part_number, normalized_part_number, name, manufacturer, category)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [partNumber, norm, partName, manufacturer, category],
            tx,
          );
          if (!insertedPart) {
            throw internalError("Failed to resolve catalog part.");
          }
          partId = insertedPart.id;
        }
      }

      if (equivalentPartNumber) {
        const eqNorm = normalizePartNumber(equivalentPartNumber);
        const eqPart = await dbQueryOne<{ id: string }>(
          `SELECT id FROM parts
           WHERE LOWER(part_number) = LOWER($1) OR normalized_part_number = $2
           LIMIT 1`,
          [equivalentPartNumber, eqNorm],
          tx,
        );
        if (eqPart && eqPart.id !== partId) {
          await dbQuery(
            `INSERT INTO part_equivalents (original_part_id, equivalent_part_id, manufacturer, verification_status)
             VALUES ($1, $2, $3, 'pending')
             ON CONFLICT (original_part_id, equivalent_part_id) DO NOTHING`,
            [eqPart.id, partId, manufacturer],
            tx,
          );
        }
      }

      const upserted = await dbQueryOne<{
        id: string;
        supplier_id: string;
        part_id: string;
        quantity_available: number;
        unit_price: string;
        currency: string;
        updated_at: Date;
      }>(
        `INSERT INTO supplier_inventory (supplier_id, part_id, quantity_available, unit_price, currency, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (supplier_id, part_id) DO UPDATE SET
           quantity_available = EXCLUDED.quantity_available,
           unit_price = EXCLUDED.unit_price,
           currency = EXCLUDED.currency,
           updated_at = NOW()
         RETURNING id, supplier_id, part_id, quantity_available, unit_price, currency, updated_at`,
        [sup.id, partId, quantityAvailable, unitPrice, currency],
        tx,
      );
      if (!upserted) {
        throw internalError("Failed to save inventory item.");
      }

      const partMeta = await dbQueryOne<{
        part_number: string;
        name: string;
        manufacturer: string;
        category: string;
      }>(
        `SELECT part_number, name, manufacturer, category FROM parts WHERE id = $1`,
        [upserted.part_id],
        tx,
      );
      if (!partMeta) {
        throw internalError("Failed to load part metadata.");
      }

      return mapInventoryRow({
        ...upserted,
        part_number: partMeta.part_number,
        part_name: partMeta.name,
        manufacturer: partMeta.manufacturer,
        category: partMeta.category,
      });
    });

    return jsonOk({ item }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
