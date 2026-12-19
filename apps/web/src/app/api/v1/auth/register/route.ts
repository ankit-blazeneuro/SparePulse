import bcrypt from "bcryptjs";
import type { AuthUser, UserRole } from "@sparepulse/shared";
import { issueSessionCookie } from "@/lib/server/auth";
import { dbQueryOne, withTx } from "@/lib/server/db";
import {
  badRequest,
  conflict,
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/lib/server/http";
import { enforceRateLimit } from "@/lib/server/rate-limit";

interface RegisterInput {
  email?: string;
  password?: string;
  role?: string;
  organizationName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    enforceRateLimit(req, "auth_register", 30);
    const body = await parseJsonBody<RegisterInput>(req);

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const role = (body.role ?? "").trim().toLowerCase();
    const organizationName = (body.organizationName ?? "").trim();
    const address = (body.address ?? "").trim();
    const latitude = body.latitude;
    const longitude = body.longitude;
    const phone = (body.phone ?? "").trim();

    const details: Record<string, string> = {};
    if (!EMAIL_RE.test(email)) {
      details.email = "A valid email address is required.";
    }
    if (password.length < 8 || password.length > 128) {
      details.password = "Password must be between 8 and 128 characters.";
    }
    if (role !== "factory" && role !== "supplier") {
      details.role = "Role must be factory or supplier.";
    }
    if (organizationName.length < 2 || organizationName.length > 160) {
      details.organizationName =
        "Organization or business name must be between 2 and 160 characters.";
    }
    if (address.length < 5 || address.length > 300) {
      details.address = "Address must be between 5 and 300 characters.";
    }
    if (
      typeof latitude !== "number" ||
      Number.isNaN(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      details.latitude = "Latitude must be between -90 and 90.";
    }
    if (
      typeof longitude !== "number" ||
      Number.isNaN(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      details.longitude = "Longitude must be between -180 and 180.";
    }
    if (phone.length < 7 || phone.length > 25) {
      details.phone = "A valid phone or WhatsApp number is required.";
    }

    if (Object.keys(details).length > 0) {
      throw badRequest(
        "validation_error",
        "Please fix registration fields.",
        details,
      );
    }

    const passHash = await bcrypt.hash(password, 10);

    const { user, organization } = await withTx(async (tx) => {
      const existing = await dbQueryOne<{ exists: boolean }>(
        `SELECT EXISTS(SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)) AS exists`,
        [email],
        tx,
      );
      if (existing?.exists) {
        throw conflict(
          "email_taken",
          "An account with this email already exists.",
        );
      }

      const userRow = await dbQueryOne<{ id: string }>(
        `INSERT INTO users (email, password_hash, role)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [email, passHash, role],
        tx,
      );
      if (!userRow) {
        throw new Error("Failed to create user account.");
      }

      let orgId = "";
      let orgPayload: Record<string, unknown>;

      if (role === "factory") {
        const orgRow = await dbQueryOne<{ id: string }>(
          `INSERT INTO factories (user_id, organization_name, address, latitude, longitude, phone)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [userRow.id, organizationName, address, latitude, longitude, phone],
          tx,
        );
        if (!orgRow) throw new Error("Failed to create factory profile.");
        orgId = orgRow.id;
        orgPayload = {
          id: orgId,
          organizationName,
          address,
          latitude,
          longitude,
          phone,
        };
      } else {
        const orgRow = await dbQueryOne<{ id: string }>(
          `INSERT INTO suppliers (user_id, business_name, address, latitude, longitude, phone, verification_status)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending')
           RETURNING id`,
          [userRow.id, organizationName, address, latitude, longitude, phone],
          tx,
        );
        if (!orgRow) throw new Error("Failed to create supplier profile.");
        orgId = orgRow.id;
        orgPayload = {
          id: orgId,
          businessName: organizationName,
          address,
          latitude,
          longitude,
          phone,
          verificationStatus: "pending",
        };
      }

      const authUser: AuthUser = {
        id: userRow.id,
        email,
        role: role as UserRole,
        organizationId: orgId,
      };
      return { user: authUser, organization: orgPayload };
    });

    const res = jsonOk({ token: "", user, organization }, 201);
    const token = issueSessionCookie(res, user);
    return NextResponseWithToken(res, token, user, organization, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";

function NextResponseWithToken(
  cookieSource: NextResponse,
  token: string,
  user: AuthUser,
  organization: Record<string, unknown> | null,
  status: number,
) {
  const res = NextResponse.json({ token, user, organization }, { status });
  for (const cookie of cookieSource.cookies.getAll()) {
    res.cookies.set(cookie);
  }
  return res;
}
