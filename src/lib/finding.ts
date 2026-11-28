import { createHash } from "node:crypto";
import type { Finding, Severity } from "@/types/scan";

export function createFinding(input: Omit<Finding, "id">): Finding {
  const identity = [input.ruleId, input.path ?? "", input.line ?? "", input.title].join(":");
  return {
    id: createHash("sha256").update(identity).digest("hex").slice(0, 16),
    ...input
  };
}

export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4
};

export function sortFindings(findings: Finding[]) {
  return [...findings].sort((left, right) => {
    const severity = SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity];
    if (severity !== 0) return severity;
    return (left.path ?? "").localeCompare(right.path ?? "") || (left.line ?? 0) - (right.line ?? 0);
  });
}
