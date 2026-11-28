type Bucket = { count: number; resetAt: number };

const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 5;

const globalRateLimit = globalThis as typeof globalThis & {
  __gitOnboardingRateLimit?: Map<string, Bucket>;
};

const buckets = globalRateLimit.__gitOnboardingRateLimit ?? new Map<string, Bucket>();
globalRateLimit.__gitOnboardingRateLimit = buckets;

export function takeRateLimit(key: string, now = Date.now()) {
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: LIMIT - 1, retryAfterSeconds: 0 };
  }

  if (existing.count >= LIMIT) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    };
  }

  existing.count += 1;
  return { allowed: true, remaining: LIMIT - existing.count, retryAfterSeconds: 0 };
}

export function requestClientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}
