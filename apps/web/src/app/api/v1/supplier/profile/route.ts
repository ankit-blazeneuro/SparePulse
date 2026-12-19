import { requireAuth } from "@/lib/server/auth";
import { dbQueryOne } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  jsonOk,
  notFound,
  parseJsonBody,
} from "@/lib/server/http";

export const dynamic = "force-dynamic";

interface SupplierRow {
  id: string;
  business_name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  verification_status: string;
  reliability_score: string;
}

function mapSupplierRow(row: SupplierRow) {
  return {
    id: row.id,
    businessName: row.business_name,
    address: row.address,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    phone: row.phone,
    verificationStatus: row.verification_status,
    reliabilityScore: Number(row.reliability_score),
  };
}

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);
    const row = await dbQueryOne<SupplierRow>(
      `SELECT id, business_name, address, latitude, longitude, phone,
              verification_status, reliability_score
       FROM suppliers
       WHERE user_id = $1`,
      [claims.sub],
    );
    if (!row) {
      throw notFound("supplier_not_found", "Supplier profile not found.");
    }
    return jsonOk({ supplier: mapSupplierRow(row) });
  } catch (err) {
    return handleApiError(err);
  }
}

interface UpdateSupplierInput {
  businessName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
}

export async function PUT(req: Request) {
  try {
    const claims = requireAuth(req, ["supplier", "admin"]);
    const body = await parseJsonBody<UpdateSupplierInput>(req);

    const businessName = (body.businessName ?? "").trim();
    const address = (body.address ?? "").trim();
    const phone = (body.phone ?? "").trim();
    const latitude = body.latitude;
    const longitude = body.longitude;

    const details: Record<string, string> = {};
    if (businessName.length < 2 || businessName.length > 160) {
      details.businessName = "Business name must be 2 to 160 characters.";
    }
    if (address.length < 5 || address.length > 300) {
      details.address = "Address must be 5 to 300 characters.";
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
      details.phone = "Valid phone or WhatsApp number is required.";
    }

    if (Object.keys(details).length > 0) {
      throw badRequest(
        "validation_error",
        "Invalid supplier profile fields.",
        details,
      );
    }

    const row = await dbQueryOne<SupplierRow>(
      `UPDATE suppliers
       SET business_name = $2,
           address = $3,
           latitude = $4,
           longitude = $5,
           phone = $6,
           updated_at = NOW()
       WHERE user_id = $1
       RETURNING id, business_name, address, latitude, longitude, phone,
                 verification_status, reliability_score`,
      [claims.sub, businessName, address, latitude, longitude, phone],
    );
    if (!row) {
      throw notFound("supplier_not_found", "Supplier profile not found.");
    }

    return jsonOk({ supplier: mapSupplierRow(row) });
  } catch (err) {
    return handleApiError(err);
  }
}
