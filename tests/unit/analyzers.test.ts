import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeDependencies } from "@/lib/analyzers/dependencies";
import { analyzeHardcodedPaths } from "@/lib/analyzers/hardcoded-paths";
import { analyzeReadme } from "@/lib/analyzers/readme";
import { analyzeStartup } from "@/lib/analyzers/startup";
import { analyzeWindowsScripts } from "@/lib/analyzers/windows-scripts";
import type { AnalysisContext } from "@/types/scan";

function context(entries: Record<string, string>): AnalysisContext {
  return {
    rootDir: path.resolve("fixture"),
    files: Object.entries(entries).map(([relativePath, content]) => ({
      relativePath,
      absolutePath: path.resolve("fixture", relativePath),
      content,
      size: Buffer.byteLength(content)
    })),
    scannedBytes: Object.values(entries).reduce((sum, content) => sum + Buffer.byteLength(content), 0),
    skippedFiles: 0
  };
}

describe("readiness analyzers", () => {
  const ready = context({
    "README.md": "# Sample\nA useful service that demonstrates a complete onboarding document for maintainers.\n## 前置条件\nNode 24\n## 安装\n`pnpm install`\n## 启动\n`pnpm dev`\n## 配置\n复制 `.env.example`。",
    "package.json": JSON.stringify({ engines: { node: ">=24" }, scripts: { dev: "next dev", build: "next build", test: "vitest" } }),
    "pnpm-lock.yaml": "lockfileVersion: '9.0'",
    ".nvmrc": "24",
    ".env.example": "TOKEN=",
    "scripts/start.ps1": "pnpm dev",
    "scripts/start.sh": "pnpm dev"
  });

  it("awards full documentation and dependency points to a complete fixture", () => {
    expect(analyzeReadme(ready).score?.score).toBe(25);
    expect(analyzeDependencies(ready).score?.score).toBe(20);
  });

  it("discovers package scripts, example config, and portable Windows alternatives", () => {
    const startup = analyzeStartup(ready);
    expect(startup.score?.score).toBe(20);
    const windows = analyzeWindowsScripts(ready, startup.data.hasPortableEntry);
    expect(windows.data.scripts).toHaveLength(1);
    expect(windows.data.unsupportedCount).toBe(0);
  });

  it("reports missing readiness artifacts", () => {
    const empty = context({ "main.ts": "console.log('hello')" });
    expect(analyzeReadme(empty).findings[0].ruleId).toBe("readme.missing");
    expect(analyzeDependencies(empty).findings.some((item) => item.ruleId === "dependencies.manifest-missing")).toBe(true);
    expect(analyzeStartup(empty).findings.some((item) => item.ruleId === "startup.command-missing")).toBe(true);
  });

  it("reports incomplete README and manifest reproducibility gaps", () => {
    const partial = context({
      "README.md": "# Tiny\nShort note.",
      "package.json": JSON.stringify({ scripts: { lint: "eslint ." } }),
      "run.cmd": "node server.js"
    });
    const readme = analyzeReadme(partial);
    const dependencies = analyzeDependencies(partial);
    const startup = analyzeStartup(partial);
    const windows = analyzeWindowsScripts(partial, startup.data.hasPortableEntry);
    expect(readme.score?.score).toBe(8);
    expect(dependencies.score?.score).toBe(8);
    expect(startup.score?.score).toBe(0);
    expect(windows.data.unsupportedCount).toBe(1);
    expect(windows.findings.some((finding) => finding.ruleId === "windows.portable-alternative-missing")).toBe(true);
  });

  it("detects high-confidence absolute paths but ignores placeholders", () => {
    const paths = analyzeHardcodedPaths(
      context({
        "config.ts": 'const win = "C:\\Users\\alice\\project";\nconst mac = "/Users/alice/project";\nconst linux = "/home/alice/project";',
        "README.md": "Use /Users/example/project or ${HOME}/project"
      })
    );
    expect(paths.data.count).toBe(3);
    expect(paths.findings.every((finding) => finding.snippet)).toBe(true);
  });

  it("detects POSIX system paths with medium confidence", () => {
    const paths = analyzeHardcodedPaths(context({ "service.conf": 'cache_dir="/var/lib/my-service/cache"' }));
    expect(paths.findings[0]).toMatchObject({ ruleId: "path.posix-system", confidence: "medium" });
  });
});
