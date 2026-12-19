import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import type { AuthUser, UserRole } from "@sparepulse/shared";
import { issueSessionCookie, loadOrganization } from "@/lib/server/auth";
import { dbQueryOne } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  parseJsonBody,
  unauthorized,
} from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

interface LoginInput {
  email?: string;
  password?: string;
}

export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "auth_login", 30);
    const body = await parseJsonBody<LoginInput>(req);
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      throw badRequest("validation_error", "Email and password are required.");
    }

    const userRow = await dbQueryOne<{
      id: string;
      email: string;
      password_hash: string;
      role: UserRole;
    }>(
      `SELECT id, email, password_hash, role
       FROM users
       WHERE LOWER(email) = $1`,
      [email],
    );

    if (!userRow) {
      throw unauthorized("invalid_credentials", "Invalid email or password.");
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      throw unauthorized("invalid_credentials", "Invalid email or password.");
    }

    const { organizationId, organization } = await loadOrganization(
      userRow.id,
      userRow.role,
    );

    const user: AuthUser = {
      id: userRow.id,
      email: userRow.email,
      role: userRow.role,
      organizationId,
    };

    const tempRes = NextResponse.json({});
    const token = issueSessionCookie(tempRes, user);
    const res = NextResponse.json({ token, user, organization }, { status: 200 });
    for (const cookie of tempRes.cookies.getAll()) {
      res.cookies.set(cookie);
    }
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
