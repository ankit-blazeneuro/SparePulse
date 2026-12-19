import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import { handleApiError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    requireAuth(req, ["admin"]);

    const res = await dbQuery<{
      id: string;
      factory_name: string;
      part_number: string;
      part_name: string;
      quantity: number;
      urgency: string;
      status: string;
      created_at: Date;
      match_count: number;
      response_count: number;
    }>(
      `SELECT
        r.id, f.organization_name AS factory_name, r.part_number, r.part_name,
        r.quantity, r.urgency, r.status, r.created_at,
        COUNT(DISTINCT sm.id)::int AS match_count,
        COUNT(DISTINCT sr.id)::int AS response_count
       FROM requests r
       JOIN factories f ON f.id = r.factory_id
       LEFT JOIN supplier_matches sm ON sm.request_id = r.id
       LEFT JOIN supplier_responses sr ON sr.request_id = r.id
       GROUP BY r.id, f.organization_name
       ORDER BY r.created_at DESC
       LIMIT 100`,
    );

    return jsonOk({
      requests: res.rows.map((r) => ({
        id: r.id,
        factoryName: r.factory_name,
        partNumber: r.part_number,
        partName: r.part_name,
        quantity: r.quantity,
        urgency: r.urgency,
        status: r.status,
        createdAt: r.created_at.toISOString(),
        matchCount: r.match_count,
        responseCount: r.response_count,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
