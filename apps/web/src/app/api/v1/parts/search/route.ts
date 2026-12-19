import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import { handleApiError, jsonOk } from "@/lib/server/http";
import { normalizePartNumber } from "@/lib/server/parts";

export const dynamic = "force-dynamic";

interface PartSummaryRow {
  id: string;
  part_number: string;
  name: string;
  manufacturer: string;
  category: string;
}

export async function GET(req: Request) {
  try {
    requireAuth(req);
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim();

    let rows: PartSummaryRow[];
    if (!q) {
      const res = await dbQuery<PartSummaryRow>(
        `SELECT id, part_number, name, manufacturer, category
         FROM parts
         ORDER BY part_number ASC
         LIMIT 20`,
      );
      rows = res.rows;
    } else {
      const normQ = normalizePartNumber(q);
      const res = await dbQuery<PartSummaryRow>(
        `SELECT id, part_number, name, manufacturer, category
         FROM parts
         WHERE normalized_part_number ILIKE $1 || '%'
            OR part_number ILIKE '%' || $2 || '%'
            OR name ILIKE '%' || $2 || '%'
         ORDER BY
           CASE WHEN normalized_part_number = $1 THEN 0
                WHEN normalized_part_number LIKE $1 || '%' THEN 1
                ELSE 2 END,
           part_number ASC
         LIMIT 15`,
        [normQ, q],
      );
      rows = res.rows;
    }

    return jsonOk({
      parts: rows.map((r) => ({
        id: r.id,
        partNumber: r.part_number,
        name: r.name,
        manufacturer: r.manufacturer,
        category: r.category,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
