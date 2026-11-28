import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { RULE_VERSION, SCAN_LIMITS } from "@/config/limits";
import { buildAiAdvice } from "@/lib/advice/dashscope";
import { buildDeterministicAdvice } from "@/lib/advice/deterministic";
import { analyzeDependencies } from "@/lib/analyzers/dependencies";
import { analyzeHardcodedPaths } from "@/lib/analyzers/hardcoded-paths";
import { analyzeReadme } from "@/lib/analyzers/readme";
import { analyzeSecrets } from "@/lib/analyzers/secrets";
import { analyzeStartup } from "@/lib/analyzers/startup";
import { analyzeWindowsScripts } from "@/lib/analyzers/windows-scripts";
import { safeExtractZip } from "@/lib/archive/safe-extract";
import { ScanError } from "@/lib/errors";
import { sortFindings } from "@/lib/finding";
import { downloadRepositoryArchive, resolveRepository } from "@/lib/github/client";
import { normalizeRepositoryUrl } from "@/lib/security/repository-url";
import { calculateScore } from "@/lib/scoring/score";
import { collectSourceFiles } from "@/lib/scan/collect-files";
import type { ScanJobStatus, ScanResult } from "@/types/scan";

export type ScanProgress = (status: ScanJobStatus, progress: number) => void;

export async function runRepositoryScan(
  repositoryUrl: string,
  aiAdviceRequested: boolean,
  onProgress: ScanProgress,
  externalSignal: AbortSignal
): Promise<ScanResult> {
  const startedAt = Date.now();
  const timeoutController = new AbortController();
  const timeout = setTimeout(
    () => timeoutController.abort(new ScanError("SCAN_TIMEOUT", "扫描超过 90 秒资源时限。", 408)),
    SCAN_LIMITS.timeoutMs
  );
  const signal = AbortSignal.any([externalSignal, timeoutController.signal]);
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "git-onboarding-check-"));
  const extractedDir = path.join(tempDir, "repository");

  try {
    const normalized = normalizeRepositoryUrl(repositoryUrl);
    onProgress("fetching", 10);
    const repository = await resolveRepository(normalized, signal);
    const archive = await downloadRepositoryArchive(repository, signal);
    onProgress("fetching", 30);
    const extraction = await safeExtractZip(archive, extractedDir);
    const context = await collectSourceFiles(extractedDir, signal, extraction.skippedFiles);
    if (!context.files.length) {
      throw new ScanError("EMPTY_REPOSITORY", "仓库没有可分析的文本文件。", 422);
    }

    onProgress("analyzing", 45);
    const readme = analyzeReadme(context);
    const dependencies = analyzeDependencies(context);
    const startup = analyzeStartup(context);
    const windows = analyzeWindowsScripts(context, startup.data.hasPortableEntry);
    const hardcodedPaths = analyzeHardcodedPaths(context);
    onProgress("analyzing", 70);
    const secrets = await analyzeSecrets(context);

    const findings = sortFindings([
      ...readme.findings,
      ...dependencies.findings,
      ...startup.findings,
      ...windows.findings,
      ...hardcodedPaths.findings,
      ...secrets.findings
    ]).slice(0, SCAN_LIMITS.findingLimit);

    onProgress("scoring", 85);
    const score = calculateScore({
      documentation: readme.score!,
      dependencies: dependencies.score!,
      startup: startup.score!,
      pathFindingCount: hardcodedPaths.data.count,
      unsupportedWindowsScripts: windows.data.unsupportedCount,
      findings
    });
    const advice = buildDeterministicAdvice(findings);
    const aiAdvice = await buildAiAdvice(aiAdviceRequested, score, findings, signal);

    return {
      repository,
      scannedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      ruleVersion: RULE_VERSION,
      coverage: {
        status: "complete",
        note: "已分析默认分支当前提交的可扫描文本；不包含 Git 历史、Issue、PR 或子模块内容。"
      },
      score,
      findings,
      inventory: {
        readmePath: readme.data.readmePath,
        manifests: dependencies.data.manifests,
        lockfiles: dependencies.data.lockfiles,
        runtimeFiles: dependencies.data.runtimeFiles,
        startupCommands: startup.data.commands,
        windowsScripts: windows.data.scripts,
        scannedFiles: context.files.length,
        scannedBytes: context.scannedBytes,
        skippedFiles: context.skippedFiles
      },
      advice,
      aiAdvice
    };
  } catch (error) {
    if (signal.aborted) {
      if (externalSignal.aborted) throw new ScanError("SCAN_CANCELLED", "扫描已取消。", 409);
      throw signal.reason instanceof ScanError
        ? signal.reason
        : new ScanError("SCAN_TIMEOUT", "扫描超过 90 秒资源时限。", 408);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    await rm(tempDir, { recursive: true, force: true });
  }
}
