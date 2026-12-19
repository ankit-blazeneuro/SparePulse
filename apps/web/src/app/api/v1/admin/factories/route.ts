import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import { handleApiError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    requireAuth(req, ["admin"]);

    const res = await dbQuery<{
      id: string;
      email: string;
      organization_name: string;
      address: string;
      phone: string;
      created_at: Date;
      request_count: number;
    }>(
      `SELECT f.id, u.email, f.organization_name, f.address, f.phone, f.created_at,
              COUNT(req.id)::int AS request_count
       FROM factories f
       JOIN users u ON u.id = f.user_id
       LEFT JOIN requests req ON req.factory_id = f.id
       GROUP BY f.id, u.email
       ORDER BY f.created_at DESC`,
    );

    return jsonOk({
      factories: res.rows.map((r) => ({
        id: r.id,
        email: r.email,
        organizationName: r.organization_name,
        address: r.address,
        phone: r.phone,
        createdAt: r.created_at.toISOString(),
        requestCount: r.request_count,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
