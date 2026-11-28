import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { SCAN_LIMITS } from "@/config/limits";
import { ScanError } from "@/lib/errors";
import type { AnalysisContext, SourceFile } from "@/types/scan";

const SKIPPED_DIRECTORIES = new Set([".git", "node_modules", ".next", ".cache", "coverage"]);
const BINARY_EXTENSIONS = new Set([
  ".7z",
  ".avi",
  ".bmp",
  ".class",
  ".dll",
  ".dylib",
  ".exe",
  ".gif",
  ".gz",
  ".ico",
  ".jar",
  ".jpeg",
  ".jpg",
  ".mov",
  ".mp3",
  ".mp4",
  ".pdf",
  ".png",
  ".pyc",
  ".so",
  ".tar",
  ".ttf",
  ".wav",
  ".webp",
  ".woff",
  ".woff2",
  ".zip"
]);

function looksBinary(buffer: Buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8_192));
  for (const byte of sample) {
    if (byte === 0) return true;
  }
  return false;
}

async function discover(rootDir: string, signal: AbortSignal) {
  const files: string[] = [];
  const pending = [rootDir];

  while (pending.length) {
    if (signal.aborted) throw signal.reason;
    const current = pending.pop()!;
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name)) pending.push(absolute);
      } else if (entry.isFile()) {
        files.push(absolute);
      }
    }
    if (files.length > SCAN_LIMITS.extractedFiles) {
      throw new ScanError("FILE_COUNT_LIMIT", "仓库文件数量超过 MVP 上限。", 413);
    }
  }

  return files.sort();
}

export async function collectSourceFiles(
  rootDir: string,
  signal: AbortSignal,
  initialSkippedFiles = 0
): Promise<AnalysisContext> {
  const paths = await discover(rootDir, signal);
  const files: SourceFile[] = [];
  let skippedFiles = initialSkippedFiles;
  let scannedBytes = 0;

  for (let index = 0; index < paths.length; index += 1) {
    if (signal.aborted) throw signal.reason;
    const absolutePath = paths[index];
    const extension = path.extname(absolutePath).toLowerCase();
    if (BINARY_EXTENSIONS.has(extension)) {
      skippedFiles += 1;
      continue;
    }

    const fileStat = await stat(absolutePath);
    if (fileStat.size > SCAN_LIMITS.scannedFileBytes) {
      skippedFiles += 1;
      continue;
    }

    const buffer = await readFile(absolutePath);
    if (looksBinary(buffer)) {
      skippedFiles += 1;
      continue;
    }

    scannedBytes += buffer.byteLength;
    if (scannedBytes > SCAN_LIMITS.scannedTextBytes) {
      throw new ScanError("SCAN_TEXT_LIMIT", "可扫描文本总量超过 80 MiB 的 MVP 上限。", 413);
    }

    files.push({
      absolutePath,
      relativePath: path.relative(rootDir, absolutePath).split(path.sep).join("/"),
      size: buffer.byteLength,
      content: buffer.toString("utf8")
    });

    if (index > 0 && index % 100 === 0) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  }

  return { rootDir, files, skippedFiles, scannedBytes };
}
