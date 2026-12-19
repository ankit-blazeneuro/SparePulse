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
      business_name: string;
      address: string;
      phone: string;
      verification_status: string;
      reliability_score: string;
      created_at: Date;
      inventory_count: number;
      response_count: number;
    }>(
      `SELECT s.id, u.email, s.business_name, s.address, s.phone,
              s.verification_status, s.reliability_score, s.created_at,
              COUNT(DISTINCT si.id)::int AS inventory_count,
              COUNT(DISTINCT sr.id)::int AS response_count
       FROM suppliers s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN supplier_inventory si ON si.supplier_id = s.id
       LEFT JOIN supplier_responses sr ON sr.supplier_id = s.id
       GROUP BY s.id, u.email
       ORDER BY s.created_at DESC`,
    );

    return jsonOk({
      suppliers: res.rows.map((r) => ({
        id: r.id,
        email: r.email,
        businessName: r.business_name,
        address: r.address,
        phone: r.phone,
        verificationStatus: r.verification_status,
        reliabilityScore: Number(r.reliability_score),
        createdAt: r.created_at.toISOString(),
        inventoryCount: r.inventory_count,
        responseCount: r.response_count,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
