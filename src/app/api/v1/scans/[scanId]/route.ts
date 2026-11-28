import { NextResponse } from "next/server";
import { problem } from "@/lib/http/problem";
import { cancelJob, getJob } from "@/lib/jobs/job-store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ scanId: string }> };

export async function GET(_request: Request, context: Context) {
  const { scanId } = await context.params;
  const job = getJob(scanId);
  if (!job) return problem(404, "SCAN_NOT_FOUND", "扫描不存在", "任务不存在或结果已经过期。 ");
  return NextResponse.json(job, { headers: { "cache-control": "no-store" } });
}

export async function DELETE(_request: Request, context: Context) {
  const { scanId } = await context.params;
  const job = cancelJob(scanId);
  if (!job) return problem(404, "SCAN_NOT_FOUND", "扫描不存在", "任务不存在或结果已经过期。 ");
  return NextResponse.json({ scanId, status: "cancelled" });
}
