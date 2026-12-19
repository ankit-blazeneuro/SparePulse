import type {
  AuthUser,
  CreateRequestResponse,
  LiveMatchResponseItem,
  LiveResponseSummary,
  ProcurementRequest,
  ResponseStatus,
  SupplierMatch,
  UrgencyLevel,
  UserRole,
  VerificationStatus,
} from "@sparepulse/shared";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";

const TOKEN_STORAGE_KEY = "sparepulse_jwt";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const errObj = body?.error;
    throw new ApiClientError(
      res.status,
      errObj?.code || "request_failed",
      errObj?.message || `Request failed with status ${res.status}`,
      errObj?.details,
    );
  }
  return body as T;
}

// Health
export const getApiHealth = () =>
  apiFetch<{ status: string; database: string }>("/api/v1/health");

// Auth
export interface AuthSessionResponse {
  token: string;
  user: AuthUser;
  organization: Record<string, unknown> | null;
}

export const registerAccount = (payload: {
  email: string;
  password: string;
  role: "factory" | "supplier";
  organizationName: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
}) =>
  apiFetch<AuthSessionResponse>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const loginAccount = (payload: { email: string; password: string }) =>
  apiFetch<AuthSessionResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const logoutAccount = () =>
  apiFetch<{ status: string }>("/api/v1/auth/logout", { method: "POST" });

export const getMe = () =>
  apiFetch<{ user: AuthUser; organization: Record<string, unknown> | null }>("/api/v1/auth/me");

// Parts
export interface PartCatalogItem {
  id: string;
  partNumber: string;
  name: string;
  manufacturer: string;
  category: string;
}

export const searchParts = async (query: string): Promise<PartCatalogItem[]> => {
  const qs = new URLSearchParams({ q: query });
  const data = await apiFetch<{ parts: PartCatalogItem[] }>(
    `/api/v1/parts/search?${qs.toString()}`,
  );
  return data.parts;
};

// Factory
export interface FactoryProfile {
  id: string;
  organizationName: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  downtimeCostPerHour?: number | null;
  baselineManualSourcingHours: number;
}

export const getFactoryProfile = () =>
  apiFetch<{ factory: FactoryProfile }>("/api/v1/factory/profile").then((d) => d.factory);

export const updateFactoryProfile = (payload: {
  organizationName: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  downtimeCostPerHour?: number | null;
  baselineManualSourcingHours?: number;
}) =>
  apiFetch<{ factory: FactoryProfile }>("/api/v1/factory/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  }).then((d) => d.factory);

export interface FactoryAnalytics {
  totalRequests: number;
  avgTimeToFirstResponseSeconds: number | null;
  totalSuppliersContacted: number;
  totalResponsesReceived: number;
  supplierResponseRate: number;
  avgSupplierDistanceKm: number | null;
  requestsFulfilled: number;
  downtimeCostPerHour: number | null;
  baselineManualSourcingHours: number;
  estimatedDowntimeSavedHours: number | null;
  estimatedDowntimeSavedAmount: number | null;
}

export const getFactoryAnalytics = () =>
  apiFetch<{ analytics: FactoryAnalytics }>("/api/v1/factory/analytics").then(
    (d) => d.analytics,
  );

// Requests
export interface CreateRequestPayload {
  partNumber: string;
  partName: string;
  quantity: number;
  urgency: UrgencyLevel;
  locationLabel?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  imageUrl?: string | null;
}

export const createProcurementRequest = (payload: CreateRequestPayload) =>
  apiFetch<CreateRequestResponse>("/api/v1/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const listRequests = () =>
  apiFetch<{ requests: ProcurementRequest[] }>("/api/v1/requests").then((d) => d.requests);

export const getRequestDetail = (id: string) =>
  apiFetch<{ request: ProcurementRequest; matches: SupplierMatch[] }>(
    `/api/v1/requests/${encodeURIComponent(id)}`,
  );

export const getLiveRequestResponses = (id: string) =>
  apiFetch<{
    request: ProcurementRequest;
    summary: LiveResponseSummary;
    items: LiveMatchResponseItem[];
  }>(`/api/v1/requests/${encodeURIComponent(id)}/responses`);

export const generateWhatsAppLink = (requestId: string, supplierId: string) =>
  apiFetch<{
    supplierId: string;
    supplierName: string;
    whatsappUrl: string;
    responseUrl: string;
    expiresAt: string;
    notificationStatus: string;
  }>(
    `/api/v1/requests/${encodeURIComponent(requestId)}/matches/${encodeURIComponent(supplierId)}/whatsapp-link`,
    { method: "POST" },
  );

export const markWhatsAppShared = (requestId: string, supplierId: string) =>
  apiFetch<{ notificationStatus: string }>(
    `/api/v1/requests/${encodeURIComponent(requestId)}/matches/${encodeURIComponent(supplierId)}/whatsapp-shared`,
    { method: "POST" },
  );

export const confirmSupplier = (requestId: string, supplierId: string) =>
  apiFetch<{ request: ProcurementRequest }>(
    `/api/v1/requests/${encodeURIComponent(requestId)}/confirm`,
    {
      method: "POST",
      body: JSON.stringify({ supplierId }),
    },
  );

export const cancelRequest = (requestId: string) =>
  apiFetch<{ status: string }>(`/api/v1/requests/${encodeURIComponent(requestId)}/cancel`, {
    method: "POST",
  });

// Uploads & AI Identification
export const uploadPartImage = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return apiFetch<{
    upload: {
      id: string;
      url: string;
      pathname: string;
      contentType: string;
      sizeBytes: number;
    };
  }>("/api/v1/uploads/part-image", {
    method: "POST",
    body: fd,
  });
};

export const identifyPartFromImage = (imageUrl: string) =>
  apiFetch<{
    candidate: {
      partNumber: string;
      partName: string;
      manufacturer: string;
      visibleMarkings: string[];
      confidence: number;
      requiresUserConfirmation: boolean;
    };
  }>("/api/v1/parts/identify", {
    method: "POST",
    body: JSON.stringify({ imageUrl }),
  });

// Public Token Response
export interface PublicTokenSummary {
  factoryName: string;
  partNumber: string;
  partName: string;
  quantity: number;
  urgency: UrgencyLevel;
  description: string;
  imageUrl?: string | null;
  locationLabel: string;
  requestStatus: string;
  supplierName: string;
  expiresAt: string;
  expired: boolean;
  alreadyResponded: boolean;
  isConfirmedForMe: boolean;
  confirmedAt?: string | null;
  submittedResponse?: {
    responseStatus: ResponseStatus;
    availableQuantity?: number | null;
    unitPrice?: number | null;
    totalPrice?: number | null;
    pickupTime: string;
    remarks: string;
    respondedAt: string;
  } | null;
}

export const getPublicRespondSummary = (token: string) =>
  apiFetch<{ summary: PublicTokenSummary }>(
    `/api/v1/public/respond/${encodeURIComponent(token)}`,
  ).then((d) => d.summary);

export const submitPublicResponse = (
  token: string,
  payload: {
    responseStatus: ResponseStatus;
    availableQuantity?: number;
    unitPrice?: number;
    totalPrice?: number;
    pickupTime?: string;
    remarks?: string;
  },
) =>
  apiFetch<{ response: NonNullable<PublicTokenSummary["submittedResponse"]> }>(
    `/api/v1/public/respond/${encodeURIComponent(token)}`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );

// Supplier Portal
export interface SupplierProfile {
  id: string;
  businessName: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  verificationStatus: VerificationStatus;
  reliabilityScore: number;
}

export interface SupplierInventoryItem {
  id: string;
  supplierId: string;
  partId: string;
  partNumber: string;
  partName: string;
  manufacturer: string;
  category: string;
  quantityAvailable: number;
  unitPrice: number;
  currency: string;
  equivalentParts?: string[];
  updatedAt: string;
}

export interface SupplierIncomingRequest {
  requestId: string;
  factoryName: string;
  locationLabel: string;
  partNumber: string;
  partName: string;
  quantity: number;
  urgency: UrgencyLevel;
  description: string;
  requestStatus: string;
  matchType: string;
  matchConfidence: number;
  distanceKm: number;
  notificationStatus: string;
  isConfirmedForMe: boolean;
  confirmedAt?: string | null;
  createdAt: string;
  response?: {
    responseStatus: ResponseStatus;
    availableQuantity?: number | null;
    unitPrice?: number | null;
    totalPrice?: number | null;
    pickupTime: string;
    remarks: string;
    respondedAt: string;
  } | null;
}

export const getSupplierProfile = () =>
  apiFetch<{ supplier: SupplierProfile }>("/api/v1/supplier/profile").then(
    (d) => d.supplier,
  );

export const updateSupplierProfile = (payload: {
  businessName: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
}) =>
  apiFetch<{ supplier: SupplierProfile }>("/api/v1/supplier/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  }).then((d) => d.supplier);

export const listSupplierInventory = () =>
  apiFetch<{ inventory: SupplierInventoryItem[] }>("/api/v1/supplier/inventory").then(
    (d) => d.inventory,
  );

export const upsertSupplierInventory = (payload: {
  partId?: string;
  partNumber?: string;
  partName?: string;
  manufacturer?: string;
  category?: string;
  equivalentPartNumber?: string;
  quantityAvailable: number;
  unitPrice: number;
  currency?: string;
}) =>
  apiFetch<{ item: SupplierInventoryItem }>("/api/v1/supplier/inventory", {
    method: "POST",
    body: JSON.stringify(payload),
  }).then((d) => d.item);

export const patchSupplierInventory = (
  id: string,
  payload: { quantityAvailable?: number; unitPrice?: number },
) =>
  apiFetch<{ item: SupplierInventoryItem }>(
    `/api/v1/supplier/inventory/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  ).then((d) => d.item);

export const deleteSupplierInventory = (id: string) =>
  apiFetch<{ deleted: boolean }>(
    `/api/v1/supplier/inventory/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );

export const listSupplierRequests = () =>
  apiFetch<{ requests: SupplierIncomingRequest[] }>("/api/v1/supplier/requests").then(
    (d) => d.requests,
  );

export const submitSupplierDirectResponse = (
  requestId: string,
  payload: {
    responseStatus: ResponseStatus;
    availableQuantity?: number;
    unitPrice?: number;
    totalPrice?: number;
    pickupTime?: string;
    remarks?: string;
  },
) =>
  apiFetch<{ response: NonNullable<SupplierIncomingRequest["response"]> }>(
    `/api/v1/supplier/requests/${encodeURIComponent(requestId)}/respond`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );

// Admin Portal
export interface AdminStats {
  totalFactories: number;
  totalSuppliers: number;
  verifiedSuppliers: number;
  pendingSuppliers: number;
  totalRequests: number;
  confirmedRequests: number;
  openReports: number;
}

export const getAdminStats = () =>
  apiFetch<{ stats: AdminStats }>("/api/v1/admin/stats").then((d) => d.stats);

export const listAdminFactories = () =>
  apiFetch<{
    factories: Array<{
      id: string;
      email: string;
      organizationName: string;
      address: string;
      phone: string;
      createdAt: string;
      requestCount: number;
    }>;
  }>("/api/v1/admin/factories").then((d) => d.factories);

export const listAdminSuppliers = () =>
  apiFetch<{
    suppliers: Array<{
      id: string;
      email: string;
      businessName: string;
      address: string;
      phone: string;
      verificationStatus: VerificationStatus;
      reliabilityScore: number;
      createdAt: string;
      inventoryCount: number;
      responseCount: number;
    }>;
  }>("/api/v1/admin/suppliers").then((d) => d.suppliers);

export const updateAdminSupplier = (
  id: string,
  payload: { verificationStatus?: VerificationStatus; reliabilityScore?: number },
) =>
  apiFetch<{ id: string; verificationStatus: VerificationStatus; reliabilityScore: number }>(
    `/api/v1/admin/suppliers/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );

export const listAdminRequests = () =>
  apiFetch<{
    requests: Array<{
      id: string;
      factoryName: string;
      partNumber: string;
      partName: string;
      quantity: number;
      urgency: UrgencyLevel;
      status: string;
      createdAt: string;
      matchCount: number;
      responseCount: number;
    }>;
  }>("/api/v1/admin/requests").then((d) => d.requests);

export const listAdminReports = () =>
  apiFetch<{
    reports: Array<{
      id: string;
      reporterEmail: string;
      targetType: string;
      targetId: string;
      reason: string;
      status: string;
      adminNotes: string;
      createdAt: string;
    }>;
  }>("/api/v1/admin/reports").then((d) => d.reports);

export const updateAdminReport = (
  id: string,
  payload: { status: string; adminNotes?: string },
) =>
  apiFetch<{ id: string; status: string }>(
    `/api/v1/admin/reports/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );

export const createReport = (payload: {
  targetType: "supplier" | "factory" | "request";
  targetId: string;
  reason: string;
}) =>
  apiFetch<{ id: string; status: string }>("/api/v1/reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export type { UserRole };
