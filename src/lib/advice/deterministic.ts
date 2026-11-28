import { SEVERITY_RANK } from "@/lib/finding";
import type { AdviceItem, Finding } from "@/types/scan";

function priorityFor(finding: Finding): AdviceItem["priority"] {
  if (finding.severity === "critical") return "P0";
  if (finding.severity === "high") return "P1";
  if (finding.severity === "medium") return "P2";
  return "P3";
}

export function buildDeterministicAdvice(findings: Finding[]): AdviceItem[] {
  const ordered = [...findings].sort(
    (left, right) => SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity]
  );
  const seen = new Set<string>();
  const advice: AdviceItem[] = [];

  for (const finding of ordered) {
    const family = finding.ruleId.split(":")[0];
    if (seen.has(family)) continue;
    seen.add(family);
    advice.push({
      priority: priorityFor(finding),
      title: finding.title,
      action: finding.recommendation,
      reason: finding.description
    });
    if (advice.length >= 6) break;
  }

  if (!advice.length) {
    advice.push({
      priority: "P3",
      title: "保持当前接入规范",
      action: "在 CI 中持续检查文档、锁文件、绝对路径和敏感信息。",
      reason: "本次默认分支快照未发现需要优先整改的问题。"
    });
  }

  return advice;
}
