import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import { handleApiError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    requireAuth(req, ["admin"]);

    const res = await dbQuery<{
      id: string;
      reporter_email: string;
      target_type: string;
      target_id: string;
      reason: string;
      status: string;
      admin_notes: string;
      created_at: Date;
    }>(
      `SELECT rep.id, u.email AS reporter_email, rep.target_type, rep.target_id,
              rep.reason, rep.status, rep.admin_notes, rep.created_at
       FROM reports rep
       JOIN users u ON u.id = rep.reporter_user_id
       ORDER BY rep.created_at DESC
       LIMIT 100`,
    );

    return jsonOk({
      reports: res.rows.map((r) => ({
        id: r.id,
        reporterEmail: r.reporter_email,
        targetType: r.target_type,
        targetId: r.target_id,
        reason: r.reason,
        status: r.status,
        adminNotes: r.admin_notes,
        createdAt: r.created_at.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
