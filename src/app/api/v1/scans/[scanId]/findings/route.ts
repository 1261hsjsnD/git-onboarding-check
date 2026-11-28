import { NextResponse } from "next/server";
import { problem } from "@/lib/http/problem";
import { getJob } from "@/lib/jobs/job-store";
import type { FindingCategory, Severity } from "@/types/scan";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ scanId: string }> };

const SEVERITIES = new Set<Severity>(["critical", "high", "medium", "low", "info"]);
const CATEGORIES = new Set<FindingCategory>([
  "documentation",
  "dependencies",
  "startup",
  "windows",
  "paths",
  "secrets"
]);

export async function GET(request: Request, context: Context) {
  const { scanId } = await context.params;
  const job = getJob(scanId);
  if (!job) return problem(404, "SCAN_NOT_FOUND", "扫描不存在", "任务不存在或结果已经过期。 ");
  if (job.status !== "complete" || !job.result) {
    return problem(409, "SCAN_NOT_COMPLETE", "扫描尚未完成", "请在任务完成后读取风险明细。 ");
  }

  const url = new URL(request.url);
  const severity = url.searchParams.get("severity") as Severity | null;
  const category = url.searchParams.get("category") as FindingCategory | null;
  const cursor = Math.max(0, Number(url.searchParams.get("cursor") ?? 0) || 0);
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") ?? 50) || 50));

  if (severity && !SEVERITIES.has(severity)) {
    return problem(400, "INVALID_FILTER", "严重度筛选无效", "请使用已支持的严重度。 ");
  }
  if (category && !CATEGORIES.has(category)) {
    return problem(400, "INVALID_FILTER", "类别筛选无效", "请使用已支持的风险类别。 ");
  }

  const filtered = job.result.findings.filter(
    (finding) => (!severity || finding.severity === severity) && (!category || finding.category === category)
  );
  const items = filtered.slice(cursor, cursor + limit);
  const nextCursor = cursor + items.length < filtered.length ? cursor + items.length : null;
  return NextResponse.json({ items, total: filtered.length, nextCursor }, { headers: { "cache-control": "no-store" } });
}
