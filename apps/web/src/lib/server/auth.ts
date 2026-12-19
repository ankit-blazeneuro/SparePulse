import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { AuthUser, UserRole } from "@sparepulse/shared";
import { getServerConfig } from "./config";
import { dbQueryOne, type DBClient } from "./db";
import { forbidden, unauthorized } from "./http";

export const SESSION_COOKIE = "sp_session";

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  org_id?: string;
  iat: number;
  exp: number;
}

export function signJwt(
  secret: string,
  claims: Omit<JwtClaims, "iat" | "exp">,
  ttlSeconds: number,
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullClaims: JwtClaims = {
    ...claims,
    iat: now,
    exp: now + ttlSeconds,
  };

  const hEnc = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");
  const pEnc = Buffer.from(JSON.stringify(fullClaims)).toString("base64url");
  const signingInput = `${hEnc}.${pEnc}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest("base64url");

  return `${signingInput}.${sig}`;
}

export function verifyJwt(secret: string, token: string): JwtClaims {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw unauthorized("invalid_token", "Session is invalid or expired.");
  }

  const signingInput = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(parts[2], "base64url");
  } catch {
    throw unauthorized("invalid_token", "Session is invalid or expired.");
  }

  if (
    expectedSig.length !== providedSig.length ||
    !crypto.timingSafeEqual(expectedSig, providedSig)
  ) {
    throw unauthorized("invalid_token", "Session is invalid or expired.");
  }

  let claims: JwtClaims;
  try {
    claims = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as JwtClaims;
  } catch {
    throw unauthorized("invalid_token", "Session is invalid or expired.");
  }

  if (!claims.sub || !claims.role || !claims.exp || claims.exp <= 0) {
    throw unauthorized("invalid_token", "Session is invalid or expired.");
  }

  if (Math.floor(Date.now() / 1000) > claims.exp) {
    throw unauthorized("invalid_token", "Session is invalid or expired.");
  }

  return claims;
}

function parseCookieHeader(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return "";
}

export function requireAuth(
  req: Request,
  allowedRoles?: UserRole[],
): JwtClaims {
  const authz = req.headers.get("authorization")?.trim() || "";
  let rawToken = "";
  if (authz.toLowerCase().startsWith("bearer ")) {
    rawToken = authz.slice(7).trim();
  } else {
    rawToken = parseCookieHeader(req.headers.get("cookie"), SESSION_COOKIE);
  }

  if (!rawToken) {
    throw unauthorized("missing_auth", "Authentication is required.");
  }

  const { jwtSecret } = getServerConfig();
  const claims = verifyJwt(jwtSecret, rawToken);

  if (allowedRoles && !allowedRoles.includes(claims.role)) {
    throw forbidden(
      "forbidden",
      "You do not have permission to perform this action.",
    );
  }

  return claims;
}

export function issueSessionCookie(
  res: NextResponse,
  user: AuthUser,
): string {
  const cfg = getServerConfig();
  const ttlSeconds = cfg.tokenTtlHours * 3600;
  const token = signJwt(
    cfg.jwtSecret,
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      ...(user.organizationId ? { org_id: user.organizationId } : {}),
    },
    ttlSeconds,
  );

  res.cookies.set(SESSION_COOKIE, token, {
    path: "/",
    maxAge: ttlSeconds,
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.appEnv === "production",
  });

  return token;
}

export function clearSessionCookie(res: NextResponse): void {
  const cfg = getServerConfig();
  res.cookies.set(SESSION_COOKIE, "", {
    path: "/",
    maxAge: -1,
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.appEnv === "production",
  });
}

export async function loadOrganization(
  userId: string,
  role: UserRole,
  client?: DBClient,
): Promise<{
  organizationId: string | undefined;
  organization: Record<string, unknown> | null;
}> {
  if (role === "factory") {
    const row = await dbQueryOne<{
      id: string;
      organization_name: string;
      address: string;
      latitude: number;
      longitude: number;
      phone: string;
      downtime_cost_per_hour: string | null;
      baseline_manual_sourcing_hours: string;
    }>(
      `SELECT id, organization_name, address, latitude, longitude, phone,
              downtime_cost_per_hour, baseline_manual_sourcing_hours
       FROM factories
       WHERE user_id = $1`,
      [userId],
      client,
    );
    if (!row) return { organizationId: undefined, organization: null };
    return {
      organizationId: row.id,
      organization: {
        id: row.id,
        organizationName: row.organization_name,
        address: row.address,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        phone: row.phone,
        downtimeCostPerHour:
          row.downtime_cost_per_hour === null
            ? null
            : Number(row.downtime_cost_per_hour),
        baselineManualSourcingHours: Number(row.baseline_manual_sourcing_hours),
      },
    };
  }

  if (role === "supplier") {
    const row = await dbQueryOne<{
      id: string;
      business_name: string;
      address: string;
      latitude: number;
      longitude: number;
      phone: string;
      verification_status: string;
      reliability_score: string;
    }>(
      `SELECT id, business_name, address, latitude, longitude, phone,
              verification_status, reliability_score
       FROM suppliers
       WHERE user_id = $1`,
      [userId],
      client,
    );
    if (!row) return { organizationId: undefined, organization: null };
    return {
      organizationId: row.id,
      organization: {
        id: row.id,
        businessName: row.business_name,
        address: row.address,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        phone: row.phone,
        verificationStatus: row.verification_status,
        reliabilityScore: Number(row.reliability_score),
      },
    };
  }

  return { organizationId: undefined, organization: null };
}
