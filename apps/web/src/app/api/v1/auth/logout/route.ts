import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { handleApiError } from "@/lib/server/http";

export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "auth_logout", 30);
    const res = NextResponse.json({ status: "logged_out" }, { status: 200 });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
