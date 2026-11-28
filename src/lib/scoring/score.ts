import { DIMENSION_LABELS, DIMENSION_MAX } from "@/config/scoring";
import type { AnalyzerScore, Finding, ScoreDimension, ScoreDimensionKey, ScoreSummary } from "@/types/scan";

type ScoreInput = {
  documentation: AnalyzerScore;
  dependencies: AnalyzerScore;
  startup: AnalyzerScore;
  pathFindingCount: number;
  unsupportedWindowsScripts: number;
  findings: Finding[];
};

function dimension(key: ScoreDimensionKey, score: number, deductions: string[]): ScoreDimension {
  return {
    key,
    label: DIMENSION_LABELS[key],
    score: Math.max(0, Math.min(DIMENSION_MAX[key], score)),
    maxScore: DIMENSION_MAX[key],
    deductions
  };
}

export function calculateScore(input: ScoreInput): ScoreSummary {
  const portabilityDeductions: string[] = [];
  const pathPenalty = Math.min(9, input.pathFindingCount * 2);
  const windowsPenalty = input.unsupportedWindowsScripts > 0 ? 4 : 0;
  if (pathPenalty) portabilityDeductions.push(`硬编码绝对路径（-${pathPenalty}）`);
  if (windowsPenalty) portabilityDeductions.push(`Windows 专用入口缺少替代方案（-${windowsPenalty}）`);

  const secretFindings = input.findings.filter((finding) => finding.category === "secrets");
  const criticalSecrets = secretFindings.filter((finding) => finding.severity === "critical");
  const highSecrets = secretFindings.filter((finding) => finding.severity === "high");
  const trackedEnv = secretFindings.some((finding) => finding.ruleId === "secret.tracked-dotenv");
  const securityDeductions: string[] = [];
  let securityScore = 20;

  if (criticalSecrets.length) {
    securityScore = 0;
    securityDeductions.push("发现私钥或同等级凭据（-20）");
  } else {
    if (trackedEnv) {
      securityScore -= 8;
      securityDeductions.push("非模板 .env 已入库（-8）");
    }
    const otherHigh = highSecrets.filter((finding) => finding.ruleId !== "secret.tracked-dotenv").length;
    const highPenalty = Math.min(12, otherHigh * 6);
    if (highPenalty) {
      securityScore -= highPenalty;
      securityDeductions.push(`高风险敏感信息（-${highPenalty}）`);
    }
  }

  const dimensions = [
    dimension("documentation", input.documentation.score, input.documentation.deductions),
    dimension("dependencies", input.dependencies.score, input.dependencies.deductions),
    dimension("startup", input.startup.score, input.startup.deductions),
    dimension("portability", 15 - pathPenalty - windowsPenalty, portabilityDeductions),
    dimension("security", securityScore, securityDeductions)
  ];

  let total = dimensions.reduce((sum, item) => sum + item.score, 0);
  const caps: string[] = [];
  if (criticalSecrets.length && total > 39) {
    total = 39;
    caps.push("存在 Critical 敏感信息，总分封顶 39");
  } else if (highSecrets.length >= 2 && total > 59) {
    total = 59;
    caps.push("存在多个 High 敏感信息风险，总分封顶 59");
  }

  const grade = total >= 85 ? "A" : total >= 70 ? "B" : total >= 50 ? "C" : "D";
  const label = grade === "A" ? "接入就绪" : grade === "B" ? "基本就绪" : grade === "C" ? "需要整改" : "暂不建议接入";

  return { total, grade, label, dimensions, caps };
}
