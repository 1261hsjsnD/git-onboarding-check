import path from "node:path";
import { createFinding } from "@/lib/finding";
import type { AnalysisContext, AnalyzerOutput, WindowsScript } from "@/types/scan";

type WindowsData = {
  scripts: WindowsScript[];
  unsupportedCount: number;
};

const WINDOWS_EXTENSIONS = new Set([".bat", ".cmd", ".ps1", ".vbs"]);

export function analyzeWindowsScripts(
  context: AnalysisContext,
  hasPortableEntry: boolean
): AnalyzerOutput<WindowsData> {
  const allPaths = new Set(context.files.map((file) => file.relativePath.toLowerCase()));
  const scripts: WindowsScript[] = context.files
    .filter((file) => WINDOWS_EXTENSIONS.has(path.posix.extname(file.relativePath).toLowerCase()))
    .map((file) => {
      const extension = path.posix.extname(file.relativePath).toLowerCase() as WindowsScript["extension"];
      const base = file.relativePath.slice(0, -extension.length).toLowerCase();
      return {
        path: file.relativePath,
        extension,
        hasPortableAlternative: hasPortableEntry || allPaths.has(`${base}.sh`)
      };
    });

  const unsupported = scripts.filter((script) => !script.hasPortableAlternative);
  const findings = [];
  if (scripts.length) {
    findings.push(
      createFinding({
        category: "windows",
        severity: "info",
        confidence: "high",
        ruleId: "windows.scripts-detected",
        title: `发现 ${scripts.length} 个 Windows 专用脚本`,
        description: scripts.slice(0, 8).map((script) => script.path).join("、"),
        recommendation: "保留平台脚本时，同时维护可移植入口并在 README 中说明适用平台。"
      })
    );
  }

  if (unsupported.length) {
    findings.push(
      createFinding({
        category: "windows",
        severity: "medium",
        confidence: "high",
        ruleId: "windows.portable-alternative-missing",
        title: "Windows 脚本缺少跨平台替代入口",
        description: `${unsupported.length} 个 Windows 脚本未找到同名 .sh 或项目级跨平台启动入口。`,
        recommendation: "增加 package script、Makefile、容器入口或同名 shell 脚本。"
      })
    );
  }

  return { findings, data: { scripts, unsupportedCount: unsupported.length } };
}
