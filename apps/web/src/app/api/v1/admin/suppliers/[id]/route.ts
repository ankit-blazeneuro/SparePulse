import { requireAuth } from "@/lib/server/auth";
import { dbQueryOne } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  isUuid,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";

interface UpdateSupplierInput {
  verificationStatus?: string | null;
  reliabilityScore?: number | null;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireAuth(req, ["admin"]);
    const { id: supplierId } = await context.params;
    if (!isUuid(supplierId)) {
      throw badRequest("invalid_supplier_id", "Invalid supplier ID.");
    }

    const body = await parseJsonBody<UpdateSupplierInput>(req);
    let verificationStatus: string | null = null;
    if (
      body.verificationStatus !== undefined &&
      body.verificationStatus !== null
    ) {
      verificationStatus = body.verificationStatus.trim().toLowerCase();
      if (
        verificationStatus !== "pending" &&
        verificationStatus !== "verified" &&
        verificationStatus !== "suspended"
      ) {
        throw badRequest(
          "validation_error",
          "verificationStatus must be pending, verified, or suspended.",
        );
      }
    }

    const reliabilityScore = body.reliabilityScore ?? null;
    if (
      reliabilityScore !== null &&
      (typeof reliabilityScore !== "number" ||
        Number.isNaN(reliabilityScore) ||
        reliabilityScore < 0 ||
        reliabilityScore > 5)
    ) {
      throw badRequest(
        "validation_error",
        "reliabilityScore must be between 0 and 5.",
      );
    }

    const row = await dbQueryOne<{
      verification_status: string;
      reliability_score: string;
    }>(
      `UPDATE suppliers
       SET verification_status = COALESCE($2, verification_status),
           reliability_score = COALESCE($3, reliability_score),
           updated_at = NOW()
       WHERE id = $1
       RETURNING verification_status, reliability_score`,
      [supplierId, verificationStatus, reliabilityScore],
    );

    if (!row) {
      throw notFound("supplier_not_found", "Supplier not found.");
    }

    return jsonOk({
      id: supplierId,
      verificationStatus: row.verification_status,
      reliabilityScore: Number(row.reliability_score),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
