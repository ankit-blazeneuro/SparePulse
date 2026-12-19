export type UserRole = "factory" | "supplier" | "admin";

export type UrgencyLevel = "normal" | "high" | "critical";

export type RequestStatus =
  | "open"
  | "matched"
  | "responded"
  | "confirmed"
  | "cancelled"
  | "expired";

export type MatchType = "exact" | "normalized" | "equivalent" | "fuzzy";

export type NotificationStatus = "pending" | "link_generated" | "shared" | "failed";

export type ResponseStatus = "available" | "unavailable";

export type VerificationStatus = "pending" | "verified" | "suspended";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  organizationId?: string;
}

export interface SupplierMatch {
  id: string;
  requestId: string;
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  supplierAddress?: string;
  partId: string;
  matchingPartNumber: string;
  matchingPartName: string;
  manufacturer?: string;
  matchType: MatchType;
  matchConfidence: number;
  isFuzzyWarning: boolean;
  rankScore: number;
  availableQuantity: number;
  unitPrice: number;
  currency: string;
  distanceKm: number;
  estimatedTravelKm: number;
  reliabilityScore: number;
  verificationStatus: VerificationStatus;
  notificationStatus: NotificationStatus;
}

export interface ProcurementRequest {
  id: string;
  factoryId: string;
  factoryName?: string;
  partId?: string | null;
  partNumber: string;
  partName: string;
  quantity: number;
  urgency: UrgencyLevel;
  description?: string;
  imageUrl?: string | null;
  locationLabel?: string;
  latitude: number;
  longitude: number;
  status: RequestStatus;
  confirmedSupplierId?: string | null;
  confirmedResponseId?: string | null;
  matchCount?: number;
  responseCount?: number;
  createdAt: string;
  updatedAt: string;
  firstResponseAt?: string | null;
  confirmedAt?: string | null;
}

export interface CreateRequestResponse {
  request: ProcurementRequest;
  matches: SupplierMatch[];
}

export interface LiveResponseSummary {
  totalMatches: number;
  suppliersContacted: number;
  responsesReceived: number;
  availableSuppliers: number;
  unavailableSuppliers: number;
  pendingResponses: number;
}

export interface LiveMatchResponseItem {
  matchId: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string;
  supplierAddress: string;
  matchingPartNumber: string;
  matchingPartName: string;
  matchType: MatchType;
  matchConfidence: number;
  isFuzzyWarning: boolean;
  rankScore: number;
  inventoryQuantity: number;
  referenceUnitPrice: number;
  currency: string;
  distanceKm: number;
  estimatedTravelKm: number;
  reliabilityScore: number;
  notificationStatus: NotificationStatus;
  responseStatus?: ResponseStatus | null;
  availableQuantity?: number | null;
  unitPrice?: number | null;
  totalPrice?: number | null;
  pickupTime?: string | null;
  remarks?: string | null;
  respondedAt?: string | null;
  isConfirmed: boolean;
}
