import { tooManyRequests } from "./http";

interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __spRateBuckets?: Map<string, Bucket>;
};

const buckets = globalForRateLimit.__spRateBuckets ?? new Map<string, Bucket>();
if (!globalForRateLimit.__spRateBuckets) {
  globalForRateLimit.__spRateBuckets = buckets;
}

export function enforceRateLimit(
  req: Request,
  scope: string,
  limitPerMinute: number,
): void {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const windowMs = 60_000;

  const existing = buckets.get(key);
  if (!existing || now > existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (existing.count >= limitPerMinute) {
    throw tooManyRequests("Too many requests. Please try again shortly.");
  }
  existing.count += 1;
}
