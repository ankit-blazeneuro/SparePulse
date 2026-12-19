import { loadOrganization, requireAuth } from "@/lib/server/auth";
import { handleApiError, jsonOk } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req);
    const { organizationId, organization } = await loadOrganization(
      claims.sub,
      claims.role,
    );

    return jsonOk({
      user: {
        id: claims.sub,
        email: claims.email,
        role: claims.role,
        organizationId,
      },
      organization,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
