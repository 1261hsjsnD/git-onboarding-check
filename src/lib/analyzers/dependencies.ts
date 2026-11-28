import path from "node:path";
import { ECOSYSTEMS } from "@/config/manifests";
import { createFinding } from "@/lib/finding";
import type { AnalysisContext, AnalyzerOutput } from "@/types/scan";

type DependencyData = {
  manifests: string[];
  lockfiles: string[];
  runtimeFiles: string[];
  ecosystems: string[];
};

function matchesName(relativePath: string, pattern: string) {
  const name = path.posix.basename(relativePath);
  if (pattern.startsWith("*.")) return name.toLowerCase().endsWith(pattern.slice(1).toLowerCase());
  return name.toLowerCase() === pattern.toLowerCase();
}

function findPaths(context: AnalysisContext, patterns: string[]) {
  return context.files
    .filter((file) => patterns.some((pattern) => matchesName(file.relativePath, pattern)))
    .map((file) => file.relativePath);
}

export function analyzeDependencies(context: AnalysisContext): AnalyzerOutput<DependencyData> {
  const manifests = findPaths(
    context,
    ECOSYSTEMS.flatMap((ecosystem) => ecosystem.manifests)
  );
  const lockfiles = findPaths(
    context,
    ECOSYSTEMS.flatMap((ecosystem) => ecosystem.lockfiles)
  );
  const runtimeFiles = findPaths(
    context,
    ECOSYSTEMS.flatMap((ecosystem) => ecosystem.runtimeFiles)
  );
  const ecosystems = ECOSYSTEMS.filter((ecosystem) =>
    manifests.some((manifest) => ecosystem.manifests.some((pattern) => matchesName(manifest, pattern)))
  ).map((ecosystem) => ecosystem.ecosystem);

  const readme = context.files.find((file) => /^readme(?:\.[a-z0-9]+)?$/i.test(file.relativePath));
  const installDocumented = Boolean(
    readme && /(?:npm|pnpm|yarn|bun)\s+(?:install|i)|pip(?:3)?\s+install|uv\s+sync|poetry\s+install|mvn\s|gradle\s|go\s+mod\s+download|cargo\s+build|dotnet\s+restore/i.test(readme.content)
  );

  let score = 0;
  const deductions: string[] = [];
  const findings = [];

  if (manifests.length) score += 8;
  else {
    deductions.push("缺少依赖清单（-8）");
    findings.push(
      createFinding({
        category: "dependencies",
        severity: "high",
        confidence: "high",
        ruleId: "dependencies.manifest-missing",
        title: "缺少可识别的依赖清单",
        description: "没有发现 package.json、pyproject.toml、go.mod 等常见依赖清单。",
        recommendation: "提交对应技术栈的依赖清单，并明确运行时版本。"
      })
    );
  }

  if (lockfiles.length) score += 6;
  else {
    deductions.push("缺少锁文件（-6）");
    findings.push(
      createFinding({
        category: "dependencies",
        severity: manifests.length ? "medium" : "low",
        confidence: "high",
        ruleId: "dependencies.lockfile-missing",
        title: "缺少依赖锁文件",
        description: "未发现与依赖清单对应的锁文件，重复安装可能得到不同版本。",
        recommendation: "使用技术栈标准锁文件并提交到仓库。"
      })
    );
  }

  if (runtimeFiles.length || context.files.some((file) => file.relativePath === "package.json" && /"engines"\s*:/.test(file.content))) {
    score += 3;
  } else {
    deductions.push("缺少运行时版本声明（-3）");
    findings.push(
      createFinding({
        category: "dependencies",
        severity: "low",
        confidence: "medium",
        ruleId: "dependencies.runtime-version-missing",
        title: "未声明运行时版本",
        description: "没有识别到 Node、Python、Java、Go 等运行时版本约束。",
        recommendation: "增加标准版本文件或在依赖清单中声明运行时版本。"
      })
    );
  }

  if (installDocumented) score += 3;
  else {
    deductions.push("README 未给出依赖安装命令（-3）");
    findings.push(
      createFinding({
        category: "dependencies",
        severity: "low",
        confidence: "medium",
        ruleId: "dependencies.install-undocumented",
        title: "缺少依赖安装说明",
        description: "README 中没有识别到常见依赖安装命令。",
        recommendation: "补充一条可复制的依赖安装命令，并说明锁文件的使用方式。"
      })
    );
  }

  return {
    findings,
    score: { score, maxScore: 20, deductions },
    data: { manifests, lockfiles, runtimeFiles, ecosystems }
  };
}
