import { NextResponse } from "next/server";

export class AppError extends Error {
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

export const badRequest = (
  code: string,
  message: string,
  details?: Record<string, string>,
) => new AppError(400, code, message, details);

export const notFound = (code: string, message: string) =>
  new AppError(404, code, message);

export const conflict = (code: string, message: string) =>
  new AppError(409, code, message);

export const unauthorized = (code: string, message: string) =>
  new AppError(401, code, message);

export const forbidden = (code: string, message: string) =>
  new AppError(403, code, message);

export const tooManyRequests = (message: string) =>
  new AppError(429, "rate_limited", message);

export const serviceUnavailable = (code: string, message: string) =>
  new AppError(503, code, message);

export const internalError = (message: string) =>
  new AppError(500, "internal_error", message);

export function jsonOk(payload: unknown, status = 200): NextResponse {
  return NextResponse.json(payload, { status });
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.status },
    );
  }
  console.error("Unhandled API error:", err);
  return NextResponse.json(
    {
      error: {
        code: "internal_error",
        message: "An unexpected server error occurred.",
      },
    },
    { status: 500 },
  );
}

const MAX_JSON_BYTES = 1 << 20; // 1 MB

export async function parseJsonBody<T>(req: Request): Promise<T> {
  const contentLength = req.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_JSON_BYTES) {
    throw badRequest("invalid_json", "Request body exceeds 1 MB limit.");
  }
  try {
    const text = await req.text();
    if (Buffer.byteLength(text, "utf8") > MAX_JSON_BYTES) {
      throw badRequest("invalid_json", "Request body exceeds 1 MB limit.");
    }
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw badRequest("invalid_json", "Malformed or unexpected JSON payload.");
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw badRequest("invalid_json", "Malformed or unexpected JSON payload.");
  }
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
