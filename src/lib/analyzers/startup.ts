import path from "node:path";
import { createFinding } from "@/lib/finding";
import type { AnalysisContext, AnalyzerOutput } from "@/types/scan";

type StartupData = {
  commands: string[];
  packageScripts: string[];
  hasPortableEntry: boolean;
  hasExampleConfig: boolean;
};

const COMMAND_PATTERN = /\b((?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|build|test)|python(?:3)?\s+[^\s`]+|uv\s+run\s+[^\s`]+|go\s+run\s+[^\s`]+|cargo\s+run|dotnet\s+run|docker\s+compose\s+up|make\s+[A-Za-z0-9_.-]+)\b/gi;

function collectPackageScripts(context: AnalysisContext) {
  const scripts = new Set<string>();
  for (const file of context.files.filter((candidate) => path.posix.basename(candidate.relativePath) === "package.json")) {
    try {
      const parsed = JSON.parse(file.content) as { scripts?: Record<string, unknown> };
      for (const [name, command] of Object.entries(parsed.scripts ?? {})) {
        if (typeof command === "string" && ["dev", "start", "build", "test", "serve"].includes(name)) {
          scripts.add(name);
        }
      }
    } catch {
      // Invalid target manifests remain untrusted data; other analyzers continue.
    }
  }
  return [...scripts].sort();
}

export function analyzeStartup(context: AnalysisContext): AnalyzerOutput<StartupData> {
  const commands = new Set<string>();
  for (const readme of context.files.filter((file) => /(^|\/)readme(?:\.[a-z0-9]+)?$/i.test(file.relativePath))) {
    for (const match of readme.content.matchAll(COMMAND_PATTERN)) commands.add(match[1].trim());
  }

  const packageScripts = collectPackageScripts(context);
  for (const script of packageScripts) commands.add(`package script: ${script}`);

  const names = new Set(context.files.map((file) => path.posix.basename(file.relativePath).toLowerCase()));
  const hasMakefile = names.has("makefile") || names.has("justfile") || names.has("taskfile.yml");
  const hasDocker = names.has("dockerfile") || names.has("compose.yml") || names.has("docker-compose.yml");
  const hasShellLauncher = context.files.some((file) => /(^|\/)(?:start|run|dev|setup|bootstrap)[^/]*\.sh$/i.test(file.relativePath));
  const hasPortableEntry = packageScripts.length > 0 || hasMakefile || hasDocker || hasShellLauncher;
  const hasExampleConfig = context.files.some((file) =>
    /(^|\/)(?:\.env\.(?:example|sample|template)|config\.example\.[^/]+|application\.example\.[^/]+)$/i.test(file.relativePath)
  );

  const hasStart = packageScripts.some((name) => ["dev", "start", "serve"].includes(name)) ||
    [...commands].some((command) => /\b(?:dev|start|serve|run|up)\b/i.test(command));
  const hasBuild = packageScripts.includes("build") || [...commands].some((command) => /\bbuild\b/i.test(command)) || hasDocker;
  const hasTest = packageScripts.includes("test") || [...commands].some((command) => /\btest\b/i.test(command));

  let score = 0;
  const findings = [];
  const deductions: string[] = [];

  const checks = [
    {
      ok: hasStart,
      points: 8,
      id: "startup.command-missing",
      title: "缺少明确的启动命令",
      severity: "high" as const,
      recommendation: "在 README 和项目脚本中提供一条可复制的启动命令。"
    },
    {
      ok: hasBuild,
      points: 4,
      id: "startup.build-missing",
      title: "缺少构建入口",
      severity: "medium" as const,
      recommendation: "为需要构建的项目提供标准 build 脚本；无需构建时在 README 中明确说明。"
    },
    {
      ok: hasTest,
      points: 3,
      id: "startup.test-missing",
      title: "缺少测试入口",
      severity: "medium" as const,
      recommendation: "增加稳定的测试命令，供接入和 CI 验证。"
    },
    {
      ok: hasExampleConfig,
      points: 3,
      id: "startup.example-config-missing",
      title: "缺少示例配置",
      severity: "low" as const,
      recommendation: "提交不含真实密钥的 .env.example 或等价配置模板。"
    },
    {
      ok: hasPortableEntry,
      points: 2,
      id: "startup.portable-entry-missing",
      title: "缺少跨平台入口",
      severity: "medium" as const,
      recommendation: "提供 package script、Makefile、容器或 shell 等跨平台入口。"
    }
  ];

  for (const check of checks) {
    if (check.ok) score += check.points;
    else {
      deductions.push(`${check.title}（-${check.points}）`);
      findings.push(
        createFinding({
          category: "startup",
          severity: check.severity,
          confidence: "medium",
          ruleId: check.id,
          title: check.title,
          description: "根据项目清单、README 和常见启动文件未识别到对应入口。",
          recommendation: check.recommendation
        })
      );
    }
  }

  return {
    findings,
    score: { score, maxScore: 20, deductions },
    data: {
      commands: [...commands].slice(0, 30),
      packageScripts,
      hasPortableEntry,
      hasExampleConfig
    }
  };
}
