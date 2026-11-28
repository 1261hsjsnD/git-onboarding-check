import { createFinding } from "@/lib/finding";
import type { AnalysisContext, AnalyzerOutput } from "@/types/scan";

type ReadmeData = {
  readmePath: string | null;
  signals: {
    purpose: boolean;
    prerequisites: boolean;
    install: boolean;
    run: boolean;
    configuration: boolean;
  };
};

function rootReadme(context: AnalysisContext) {
  return context.files.find(
    (file) => !file.relativePath.includes("/") && /^readme(?:\.[a-z0-9]+)?$/i.test(file.relativePath)
  );
}

export function analyzeReadme(context: AnalysisContext): AnalyzerOutput<ReadmeData> {
  const readme = rootReadme(context);
  const emptySignals = {
    purpose: false,
    prerequisites: false,
    install: false,
    run: false,
    configuration: false
  };

  if (!readme) {
    return {
      findings: [
        createFinding({
          category: "documentation",
          severity: "high",
          confidence: "high",
          ruleId: "readme.missing",
          title: "缺少根目录 README",
          description: "仓库根目录没有可识别的 README，接入人员无法快速确认用途与运行方式。",
          recommendation: "在根目录添加 README，至少说明用途、前置条件、安装、配置和启动命令。"
        })
      ],
      score: { score: 0, maxScore: 25, deductions: ["缺少根目录 README（-25）"] },
      data: { readmePath: null, signals: emptySignals }
    };
  }

  const content = readme.content;
  const signals = {
    purpose: content.replace(/[#>*`_\-\s]/g, "").length >= 80,
    prerequisites: /(?:prerequisite|requirements?|before you begin|前置|环境要求|准备工作)/i.test(content),
    install: /(?:^|\n)#{1,6}\s*(?:install|setup|getting started|quick start|安装|部署|快速开始)/i.test(content),
    run: /(?:^|\n)#{1,6}\s*(?:run|usage|start|development|使用|运行|启动|开发)/i.test(content),
    configuration: /(?:configuration|environment variables?|\.env|配置|环境变量)/i.test(content)
  };

  let score = 8;
  const deductions: string[] = [];
  const findings = [];

  const checks = [
    { key: "purpose" as const, points: 3, label: "项目用途说明", severity: "medium" as const },
    { key: "prerequisites" as const, points: 4, label: "前置条件", severity: "medium" as const },
    { key: "install" as const, points: 4, label: "安装步骤", severity: "medium" as const },
    { key: "run" as const, points: 4, label: "运行步骤", severity: "high" as const },
    { key: "configuration" as const, points: 2, label: "配置或环境变量说明", severity: "low" as const }
  ];

  for (const check of checks) {
    if (signals[check.key]) {
      score += check.points;
      continue;
    }
    deductions.push(`README 缺少${check.label}（-${check.points}）`);
    findings.push(
      createFinding({
        category: "documentation",
        severity: check.severity,
        confidence: "medium",
        ruleId: `readme.missing-${check.key}`,
        title: `README 缺少${check.label}`,
        description: `在 ${readme.relativePath} 中没有识别到${check.label}。`,
        recommendation: `增加清晰的${check.label}，并给出可复制执行的示例。`,
        path: readme.relativePath
      })
    );
  }

  return {
    findings,
    score: { score, maxScore: 25, deductions },
    data: { readmePath: readme.relativePath, signals }
  };
}
