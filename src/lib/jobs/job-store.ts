import { randomUUID } from "node:crypto";
import type { ScanJob } from "@/types/scan";

const state = globalThis as typeof globalThis & {
  __gitOnboardingJobs?: Map<string, ScanJob>;
  __gitOnboardingIdempotency?: Map<string, string>;
  __gitOnboardingControllers?: Map<string, AbortController>;
};

const jobs = state.__gitOnboardingJobs ?? new Map<string, ScanJob>();
const idempotency = state.__gitOnboardingIdempotency ?? new Map<string, string>();
const controllers = state.__gitOnboardingControllers ?? new Map<string, AbortController>();
state.__gitOnboardingJobs = jobs;
state.__gitOnboardingIdempotency = idempotency;
state.__gitOnboardingControllers = controllers;

function ttlMinutes() {
  const configured = Number(process.env.SCAN_RESULT_TTL_MINUTES ?? 30);
  return Number.isFinite(configured) ? Math.max(5, Math.min(120, configured)) : 30;
}

function cleanupExpired(now = Date.now()) {
  for (const [id, job] of jobs) {
    if (new Date(job.expiresAt).getTime() <= now) {
      jobs.delete(id);
      controllers.get(id)?.abort();
      controllers.delete(id);
    }
  }
  for (const [key, id] of idempotency) if (!jobs.has(id)) idempotency.delete(key);
}

export function createJob(repositoryUrl: string, aiAdviceRequested: boolean, idempotencyKey?: string) {
  cleanupExpired();
  if (idempotencyKey) {
    const existingId = idempotency.get(idempotencyKey);
    const existing = existingId ? jobs.get(existingId) : undefined;
    if (existing) return { job: existing, created: false };
  }

  const now = new Date();
  const id = randomUUID();
  const job: ScanJob = {
    id,
    repositoryUrl,
    status: "queued",
    progress: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMinutes() * 60_000).toISOString(),
    aiAdviceRequested
  };
  jobs.set(id, job);
  controllers.set(id, new AbortController());
  if (idempotencyKey) idempotency.set(idempotencyKey, id);
  return { job, created: true };
}

export function getJob(id: string) {
  cleanupExpired();
  return jobs.get(id);
}

export function updateJob(id: string, patch: Partial<ScanJob>) {
  const current = jobs.get(id);
  if (!current) return undefined;
  const updated: ScanJob = { ...current, ...patch, id: current.id, updatedAt: new Date().toISOString() };
  jobs.set(id, updated);
  return updated;
}

export function controllerForJob(id: string) {
  return controllers.get(id);
}

export function cancelJob(id: string) {
  const job = jobs.get(id);
  if (!job) return undefined;
  if (["complete", "failed", "cancelled"].includes(job.status)) {
    jobs.delete(id);
    controllers.delete(id);
    return { ...job, status: "cancelled" as const };
  }
  controllers.get(id)?.abort();
  return updateJob(id, { status: "cancelled", progress: job.progress });
}
