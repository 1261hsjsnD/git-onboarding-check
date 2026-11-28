import path from "node:path";
import { runSecretLint } from "secretlint";
import { SCAN_LIMITS } from "@/config/limits";
import { ScanError } from "@/lib/errors";
import { createFinding } from "@/lib/finding";
import { maskedRangeSnippet, redactText } from "@/lib/security/redact";
import type { AnalysisContext, AnalyzerOutput, Confidence, Finding, Severity } from "@/types/scan";

type SecretData = {
  count: number;
  trackedEnvFiles: string[];
};

type SecretLintJsonResult = Array<{
  filePath: string;
  messages: Array<{
    ruleId: string;
    ruleParentId?: string;
    message: string;
    messageId: string;
    range?: [number, number];
    loc: { start: { line: number; column: number } };
  }>;
}>;

function secretSeverity(ruleId: string): { severity: Severity; confidence: Confidence } {
  const id = ruleId.toLowerCase();
  if (id.includes("privatekey") || id.includes("secp256k1")) {
    return { severity: "critical", confidence: "high" };
  }
  if (id.includes("no-dotenv")) return { severity: "high", confidence: "high" };
  if (/(openai|anthropic|aws|github|gitlab|slack|stripe|npm|gcp|basicauth|database)/.test(id)) {
    return { severity: "high", confidence: "high" };
  }
  return { severity: "high", confidence: "medium" };
}

function relativePath(rootDir: string, filePath: string) {
  return path.relative(rootDir, filePath).split(path.sep).join("/");
}

async function secretLintFindings(context: AnalysisContext): Promise<Finding[]> {
  if (!context.files.length) return [];

  const result = await runSecretLint({
    cliOptions: {
      cwd: process.cwd(),
      filePathOrGlobList: context.files.map((file) => file.absolutePath),
      noGlob: true,
      respectGitignore: false
    },
    engineOptions: {
      cwd: process.cwd(),
      formatter: "json",
      color: false,
      terminalLink: false,
      maskSecrets: true,
      configFileJSON: {
        rules: [
          { id: "@secretlint/secretlint-rule-preset-recommend" }
        ]
      }
    }
  });

  if (result.stderr || result.stdout === null) {
    throw new ScanError("SECRET_SCANNER_FAILED", "敏感信息扫描器未能完成分析。", 500);
  }

  let parsed: SecretLintJsonResult;
  try {
    parsed = JSON.parse(result.stdout) as SecretLintJsonResult;
  } catch {
    throw new ScanError("SECRET_SCANNER_FAILED", "敏感信息扫描器返回了无效结果。", 500);
  }

  const contentByPath = new Map(context.files.map((file) => [file.relativePath, file.content]));
  const findings: Finding[] = [];

  for (const fileResult of parsed) {
    const filePath = relativePath(context.rootDir, fileResult.filePath);
    for (const message of fileResult.messages) {
      const level = secretSeverity(message.ruleId);
      findings.push(
        createFinding({
          category: "secrets",
          severity: level.severity,
          confidence: level.confidence,
          ruleId: `secretlint:${message.ruleParentId ?? message.ruleId}:${message.messageId}`,
          title: "疑似敏感信息入库",
          description: redactText(message.message),
          recommendation: "确认后立即撤销或轮换凭据，改用服务端环境变量或密钥管理服务。",
          path: filePath,
          line: message.loc.start.line,
          column: message.loc.start.column + 1,
          snippet: maskedRangeSnippet(
            contentByPath.get(filePath) ?? "",
            message.loc.start.line,
            message.range
          )
        })
      );
    }
  }

  return findings;
}

const SUPPLEMENTAL_RULES = [
  {
    id: "secret.openai-prefix",
    title: "疑似 sk- API 密钥",
    pattern: /\bsk-[A-Za-z0-9_-]{12,}\b/g,
    severity: "high" as const,
    confidence: "medium" as const
  },
  {
    id: "secret.akid-prefix",
    title: "疑似 AKID/AWS 访问标识",
    pattern: /\b(?:AKID[0-9A-Z_-]{8,}|(?:AKIA|ASIA)[0-9A-Z]{12,})\b/g,
    severity: "high" as const,
    confidence: "high" as const
  },
  {
    id: "secret.bearer-literal",
    title: "硬编码 Bearer 凭据",
    pattern: /\bBearer\s+[A-Za-z0-9._~+\/-]{16,}\b/gi,
    severity: "high" as const,
    confidence: "high" as const
  },
  {
    id: "secret.private-key-block",
    title: "私钥内容入库",
    pattern: /-----BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----/g,
    severity: "critical" as const,
    confidence: "high" as const
  }
];

function isExampleSecret(value: string) {
  return /(?:example|sample|placeholder|your[-_]|dummy|fake|\$\{|\{\{|<[^>]+>)/i.test(value);
}

function lineNumberAt(content: string, index: number) {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) if (content.charCodeAt(cursor) === 10) line += 1;
  return line;
}

function supplementalFindings(context: AnalysisContext) {
  const findings: Finding[] = [];
  for (const file of context.files) {
    for (const rule of SUPPLEMENTAL_RULES) {
      rule.pattern.lastIndex = 0;
      for (const match of file.content.matchAll(rule.pattern)) {
        if (isExampleSecret(match[0])) continue;
        const line = lineNumberAt(file.content, match.index ?? 0);
        findings.push(
          createFinding({
            category: "secrets",
            severity: rule.severity,
            confidence: rule.confidence,
            ruleId: rule.id,
            title: rule.title,
            description: "发现与已知凭据格式匹配的硬编码文本。",
            recommendation: "移除该值并轮换真实凭据，改用环境变量或密钥管理服务。",
            path: file.relativePath,
            line,
            column: 1,
            snippet: maskedRangeSnippet(file.content, line, [
              match.index ?? 0,
              (match.index ?? 0) + match[0].length
            ])
          })
        );
      }
    }
  }
  return findings;
}

function trackedEnvFindings(context: AnalysisContext) {
  const findings: Finding[] = [];
  const files: string[] = [];

  for (const file of context.files) {
    const name = path.posix.basename(file.relativePath).toLowerCase();
    const isEnv = name === ".env" || name.startsWith(".env.");
    const isTemplate = /\.(?:example|sample|template)$/.test(name) || name === ".env.example";
    if (!isEnv || isTemplate) continue;
    files.push(file.relativePath);
    findings.push(
      createFinding({
        category: "secrets",
        severity: "high",
        confidence: "high",
        ruleId: "secret.tracked-dotenv",
        title: "环境变量文件已入库",
        description: "GitHub 默认分支快照中包含非模板 .env 文件。",
        recommendation: "从版本控制移除该文件、轮换其中凭据，并仅提交 .env.example。",
        path: file.relativePath
      })
    );
  }

  return { findings, files };
}

export async function analyzeSecrets(context: AnalysisContext): Promise<AnalyzerOutput<SecretData>> {
  const trackedEnv = trackedEnvFindings(context);
  const all = [...(await secretLintFindings(context)), ...supplementalFindings(context), ...trackedEnv.findings];
  const deduped = new Map<string, Finding>();

  for (const finding of all) {
    const ruleId = finding.ruleId.toLowerCase();
    const family = ruleId.includes("dotenv")
      ? "dotenv"
      : ruleId.includes("private") || ruleId.includes("secp256k1")
        ? "private"
        : "credential";
    const location = family === "dotenv" ? 0 : (finding.line ?? 0);
    const key = `${finding.path ?? ""}:${location}:${family}`;
    const existing = deduped.get(key);
    const severityRank = { info: 0, low: 1, medium: 2, high: 3, critical: 4 } as const;
    const shouldReplace = family === "dotenv" && finding.ruleId === "secret.tracked-dotenv"
      || !existing
      || severityRank[finding.severity] > severityRank[existing.severity]
      || (severityRank[finding.severity] === severityRank[existing.severity]
        && existing.confidence !== "high"
        && finding.confidence === "high");
    if (shouldReplace) deduped.set(key, finding);
    if (deduped.size >= SCAN_LIMITS.findingLimit) break;
  }

  const findings = [...deduped.values()];
  return { findings, data: { count: findings.length, trackedEnvFiles: trackedEnv.files } };
}
