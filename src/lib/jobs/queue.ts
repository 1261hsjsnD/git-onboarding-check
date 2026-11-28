import { toPublicError } from "@/lib/errors";
import { controllerForJob, getJob, updateJob } from "@/lib/jobs/job-store";
import { runRepositoryScan } from "@/lib/scan/orchestrator";

type Task = () => Promise<void>;

const queueState = globalThis as typeof globalThis & {
  __gitOnboardingPending?: Task[];
  __gitOnboardingRunning?: number;
};

const pending = queueState.__gitOnboardingPending ?? [];
queueState.__gitOnboardingPending = pending;
queueState.__gitOnboardingRunning ??= 0;

function concurrency() {
  const configured = Number(process.env.SCAN_CONCURRENCY ?? 2);
  return Number.isFinite(configured) ? Math.max(1, Math.min(4, configured)) : 2;
}

function drain() {
  while ((queueState.__gitOnboardingRunning ?? 0) < concurrency() && pending.length) {
    const task = pending.shift()!;
    queueState.__gitOnboardingRunning = (queueState.__gitOnboardingRunning ?? 0) + 1;
    void task().finally(() => {
      queueState.__gitOnboardingRunning = Math.max(0, (queueState.__gitOnboardingRunning ?? 1) - 1);
      setImmediate(drain);
    });
  }
}

export function scheduleScan(jobId: string) {
  pending.push(async () => {
    const job = getJob(jobId);
    const controller = controllerForJob(jobId);
    if (!job || !controller || job.status === "cancelled") return;
    try {
      const result = await runRepositoryScan(
        job.repositoryUrl,
        job.aiAdviceRequested,
        (status, progress) => {
          const latest = getJob(jobId);
          if (latest && latest.status !== "cancelled") updateJob(jobId, { status, progress });
        },
        controller.signal
      );
      const latest = getJob(jobId);
      if (latest && latest.status !== "cancelled") {
        updateJob(jobId, { status: "complete", progress: 100, result });
      }
    } catch (error) {
      const latest = getJob(jobId);
      if (!latest || latest.status === "cancelled") return;
      console.error("Repository scan failed", {
        jobId,
        name: error instanceof Error ? error.name : "UnknownError",
        code: typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined,
        message: error instanceof Error ? error.message : "Unknown scan failure"
      });
      updateJob(jobId, { status: "failed", error: toPublicError(error) });
    }
  });
  setImmediate(drain);
}
