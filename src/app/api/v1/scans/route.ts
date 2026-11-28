import { NextResponse } from "next/server";
import { z } from "zod";
import { problem } from "@/lib/http/problem";
import { readBoundedJson, RequestBodyTooLargeError } from "@/lib/http/body";
import { createJob } from "@/lib/jobs/job-store";
import { scheduleScan } from "@/lib/jobs/queue";
import { requestClientKey, takeRateLimit } from "@/lib/security/rate-limit";
import { normalizeRepositoryUrl } from "@/lib/security/repository-url";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  repositoryUrl: z.string().min(1).max(300),
  aiAdvice: z.boolean().optional().default(false)
});

const MAX_REQUEST_BYTES = 4 * 1024;

export async function POST(request: Request) {
  const rate = takeRateLimit(requestClientKey(request));
  if (!rate.allowed) {
    return problem(429, "LOCAL_RATE_LIMITED", "请求过于频繁", "请等待后再次发起扫描。", rate.retryAfterSeconds);
  }

  let body: z.infer<typeof requestSchema>;
  try {
    body = requestSchema.parse(await readBoundedJson(request, MAX_REQUEST_BYTES));
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return problem(413, "REQUEST_TOO_LARGE", "请求体过大", "扫描请求不能超过 4 KiB。 ");
    }
    return problem(400, "INVALID_REQUEST", "请求格式不正确", "请提供 repositoryUrl 和可选的 aiAdvice。 ");
  }

  let canonicalUrl: string;
  try {
    canonicalUrl = normalizeRepositoryUrl(body.repositoryUrl).canonicalUrl;
  } catch (error) {
    const message = error instanceof Error ? error.message : "仓库地址不正确。";
    return problem(400, "INVALID_REPOSITORY_URL", "仓库地址不可用", message);
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (idempotencyKey && !/^[A-Za-z0-9._:-]{1,64}$/.test(idempotencyKey)) {
    return problem(400, "INVALID_IDEMPOTENCY_KEY", "幂等键不正确", "幂等键只能包含安全 ASCII 字符，最长 64 位。 ");
  }

  const { job, created } = createJob(canonicalUrl, body.aiAdvice, idempotencyKey);
  if (created) scheduleScan(job.id);

  return NextResponse.json(
    {
      scanId: job.id,
      status: job.status,
      statusUrl: `/api/v1/scans/${job.id}`,
      findingsUrl: `/api/v1/scans/${job.id}/findings`,
      reused: !created
    },
    { status: created ? 202 : 200, headers: { "x-ratelimit-remaining": String(rate.remaining) } }
  );
}
