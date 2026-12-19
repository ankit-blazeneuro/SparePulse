import { requireAuth } from "@/lib/server/auth";
import { dbQueryOne } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  internalError,
  isUuid,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";

interface CreateReportInput {
  targetType?: string;
  targetId?: string;
  reason?: string;
}

export async function POST(req: Request) {
  try {
    const claims = requireAuth(req);
    const body = await parseJsonBody<CreateReportInput>(req);
    const targetType = (body.targetType ?? "").trim().toLowerCase();
    const targetId = (body.targetId ?? "").trim();
    const reason = (body.reason ?? "").trim();

    if (
      targetType !== "supplier" &&
      targetType !== "factory" &&
      targetType !== "request"
    ) {
      throw badRequest(
        "validation_error",
        "targetType must be supplier, factory, or request.",
      );
    }
    if (!isUuid(targetId)) {
      throw badRequest("validation_error", "targetId must be a valid UUID.");
    }
    if (reason.length < 5 || reason.length > 1000) {
      throw badRequest(
        "validation_error",
        "Reason must be 5 to 1000 characters.",
      );
    }

    const row = await dbQueryOne<{ id: string }>(
      `INSERT INTO reports (reporter_user_id, target_type, target_id, reason)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [claims.sub, targetType, targetId, reason],
    );
    if (!row) {
      throw internalError("Failed to submit report.");
    }

    return jsonOk({ id: row.id, status: "open" }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
