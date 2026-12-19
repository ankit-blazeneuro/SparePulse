import { requireAuth } from "@/lib/server/auth";
import { dbQuery } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  isUuid,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";

interface UpdateReportInput {
  status?: string;
  adminNotes?: string;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireAuth(req, ["admin"]);
    const { id: reportId } = await context.params;
    if (!isUuid(reportId)) {
      throw badRequest("invalid_report_id", "Invalid report ID.");
    }

    const body = await parseJsonBody<UpdateReportInput>(req);
    const status = (body.status ?? "").trim().toLowerCase();
    const adminNotes = (body.adminNotes ?? "").trim();

    if (
      status !== "open" &&
      status !== "reviewing" &&
      status !== "resolved" &&
      status !== "dismissed"
    ) {
      throw badRequest("validation_error", "Invalid report status.");
    }

    const res = await dbQuery(
      `UPDATE reports
       SET status = $2, admin_notes = $3, updated_at = NOW()
       WHERE id = $1`,
      [reportId, status, adminNotes],
    );

    if (!res.rowCount) {
      throw notFound("report_not_found", "Report not found.");
    }

    return jsonOk({ id: reportId, status });
  } catch (err) {
    return handleApiError(err);
  }
}
