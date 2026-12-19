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

interface FactoryRow {
  id: string;
  organization_name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  downtime_cost_per_hour: string | null;
  baseline_manual_sourcing_hours: string;
}

function mapFactoryRow(row: FactoryRow) {
  return {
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
  };
}

export async function GET(req: Request) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const row = await dbQueryOne<FactoryRow>(
      `SELECT id, organization_name, address, latitude, longitude, phone,
              downtime_cost_per_hour, baseline_manual_sourcing_hours
       FROM factories
       WHERE user_id = $1`,
      [claims.sub],
    );
    if (!row) {
      throw notFound("factory_not_found", "Factory profile not found.");
    }
    return jsonOk({ factory: mapFactoryRow(row) });
  } catch (err) {
    return handleApiError(err);
  }
}

interface UpdateFactoryProfileInput {
  organizationName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  downtimeCostPerHour?: number | null;
  baselineManualSourcingHours?: number | null;
}

export async function PUT(req: Request) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const body = await parseJsonBody<UpdateFactoryProfileInput>(req);

    const organizationName = (body.organizationName ?? "").trim();
    const address = (body.address ?? "").trim();
    const phone = (body.phone ?? "").trim();
    const latitude = body.latitude;
    const longitude = body.longitude;
    const downtimeCostPerHour = body.downtimeCostPerHour ?? null;

    const details: Record<string, string> = {};
    if (organizationName.length < 2 || organizationName.length > 160) {
      details.organizationName =
        "Organization name must be 2 to 160 characters.";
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
      details.phone = "Valid phone number is required.";
    }
    if (
      downtimeCostPerHour !== null &&
      (typeof downtimeCostPerHour !== "number" ||
        Number.isNaN(downtimeCostPerHour) ||
        downtimeCostPerHour < 0)
    ) {
      details.downtimeCostPerHour =
        "Downtime cost per hour cannot be negative.";
    }

    let baselineHours = 4.0;
    if (
      body.baselineManualSourcingHours !== undefined &&
      body.baselineManualSourcingHours !== null
    ) {
      if (
        typeof body.baselineManualSourcingHours !== "number" ||
        Number.isNaN(body.baselineManualSourcingHours) ||
        body.baselineManualSourcingHours < 0 ||
        body.baselineManualSourcingHours > 168
      ) {
        details.baselineManualSourcingHours =
          "Baseline sourcing hours must be between 0 and 168.";
      } else {
        baselineHours = body.baselineManualSourcingHours;
      }
    }

    if (Object.keys(details).length > 0) {
      throw badRequest(
        "validation_error",
        "Invalid factory profile fields.",
        details,
      );
    }

    const row = await dbQueryOne<FactoryRow>(
      `UPDATE factories
       SET organization_name = $2,
           address = $3,
           latitude = $4,
           longitude = $5,
           phone = $6,
           downtime_cost_per_hour = $7,
           baseline_manual_sourcing_hours = $8,
           updated_at = NOW()
       WHERE user_id = $1
       RETURNING id, organization_name, address, latitude, longitude, phone,
                 downtime_cost_per_hour, baseline_manual_sourcing_hours`,
      [
        claims.sub,
        organizationName,
        address,
        latitude,
        longitude,
        phone,
        downtimeCostPerHour,
        baselineHours,
      ],
    );
    if (!row) {
      throw notFound("factory_not_found", "Factory profile not found.");
    }

    return jsonOk({ factory: mapFactoryRow(row) });
  } catch (err) {
    return handleApiError(err);
  }
}
