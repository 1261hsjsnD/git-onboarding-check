import { createFinding } from "@/lib/finding";
import { redactText } from "@/lib/security/redact";
import type { AnalysisContext, AnalyzerOutput } from "@/types/scan";

type PathData = { count: number };

const PATH_RULES = [
  { id: "path.windows-drive", label: "Windows 盘符绝对路径", pattern: /\b[A-Za-z]:\\(?:[^\s"'<>|]+\\?)+/g },
  { id: "path.windows-unc", label: "Windows UNC 路径", pattern: /\\\\[A-Za-z0-9._-]+\\[A-Za-z0-9$._-]+(?:\\[^\s"'<>|]+)*/g },
  { id: "path.macos-user", label: "macOS 用户绝对路径", pattern: /\/Users\/[A-Za-z0-9._-]+(?:\/[^\s"'<>]+)*/g },
  { id: "path.linux-home", label: "Linux 用户绝对路径", pattern: /\/home\/[A-Za-z0-9._-]+(?:\/[^\s"'<>]+)*/g },
  { id: "path.posix-system", label: "POSIX 系统绝对路径", pattern: /\/(?:opt|var|etc|usr\/local|srv|mnt|tmp)(?:\/[^\s"'<>]+)+/g }
];

function isPlaceholder(value: string) {
  return /(?:example|sample|placeholder|your[-_]|<|\$\{|\{\{|%[A-Za-z_]+%)/i.test(value);
}

export function analyzeHardcodedPaths(context: AnalysisContext): AnalyzerOutput<PathData> {
  const findings = [];
  const seen = new Set<string>();

  for (const file of context.files) {
    const lines = file.content.split(/\r?\n/);
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const line = lines[lineIndex];
      for (const rule of PATH_RULES) {
        rule.pattern.lastIndex = 0;
        for (const match of line.matchAll(rule.pattern)) {
          if (isPlaceholder(match[0])) continue;
          const key = `${rule.id}:${file.relativePath}:${lineIndex + 1}:${match.index}`;
          if (seen.has(key)) continue;
          seen.add(key);
          findings.push(
            createFinding({
              category: "paths",
              severity: "medium",
              confidence: rule.id === "path.posix-system" ? "medium" : "high",
              ruleId: rule.id,
              title: rule.label,
              description: "发现可能绑定开发者机器或操作系统的绝对路径。",
              recommendation: "改用项目相对路径、环境变量或平台目录 API。",
              path: file.relativePath,
              line: lineIndex + 1,
              column: (match.index ?? 0) + 1,
              snippet: redactText(line)
            })
          );
          if (findings.length >= 250) return { findings, data: { count: findings.length } };
        }
      }
    }
  }

  return { findings, data: { count: findings.length } };
}
