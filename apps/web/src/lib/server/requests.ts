import type { ProcurementRequest, RequestStatus, UrgencyLevel } from "@sparepulse/shared";
import { dbQueryOne, type DBClient } from "./db";
import { notFound } from "./http";

export interface RequestDbRow {
  id: string;
  factory_id: string;
  factory_name?: string;
  part_id: string | null;
  part_number: string;
  part_name: string;
  quantity: number;
  urgency: UrgencyLevel;
  description: string;
  image_url: string | null;
  location_label: string;
  latitude: number;
  longitude: number;
  status: RequestStatus;
  confirmed_supplier_id: string | null;
  confirmed_response_id: string | null;
  match_count?: number;
  response_count?: number;
  created_at: Date;
  updated_at: Date;
  first_response_at: Date | null;
  confirmed_at: Date | null;
}

export function mapRequestRow(
  row: RequestDbRow,
  factoryNameOverride?: string,
): ProcurementRequest {
  const factoryName = factoryNameOverride ?? row.factory_name;
  return {
    id: row.id,
    factoryId: row.factory_id,
    ...(factoryName ? { factoryName } : {}),
    partId: row.part_id,
    partNumber: row.part_number,
    partName: row.part_name,
    quantity: row.quantity,
    urgency: row.urgency,
    description: row.description,
    imageUrl: row.image_url,
    locationLabel: row.location_label,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    status: row.status,
    confirmedSupplierId: row.confirmed_supplier_id,
    confirmedResponseId: row.confirmed_response_id,
    ...(row.match_count !== undefined ? { matchCount: row.match_count } : {}),
    ...(row.response_count !== undefined
      ? { responseCount: row.response_count }
      : {}),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    firstResponseAt: row.first_response_at
      ? row.first_response_at.toISOString()
      : null,
    confirmedAt: row.confirmed_at ? row.confirmed_at.toISOString() : null,
  };
}

export async function fetchOwnedRequest(
  reqId: string,
  userId: string,
  client?: DBClient,
): Promise<ProcurementRequest> {
  const row = await dbQueryOne<RequestDbRow>(
    `SELECT
      r.id, r.factory_id, f.organization_name AS factory_name, r.part_id, r.part_number, r.part_name,
      r.quantity, r.urgency, r.description, r.image_url, r.location_label,
      r.latitude, r.longitude, r.status, r.confirmed_supplier_id, r.confirmed_response_id,
      r.created_at, r.updated_at, r.first_response_at, r.confirmed_at
     FROM requests r
     JOIN factories f ON f.id = r.factory_id
     WHERE r.id = $1 AND f.user_id = $2`,
    [reqId, userId],
    client,
  );
  if (!row) {
    throw notFound("request_not_found", "Procurement request not found.");
  }
  return mapRequestRow(row);
}
