import { dbQuery } from "@/lib/server/db";
import { handleApiError, jsonOk, internalError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await dbQuery("SELECT 1");
    return jsonOk({
      status: "ok",
      database: "connected",
      time: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return handleApiError(internalError("Database connectivity check failed."));
  }
}
