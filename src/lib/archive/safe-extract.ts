import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import yauzl, { type Entry, type ZipFile } from "yauzl";
import { SCAN_LIMITS } from "@/config/limits";
import { ScanError } from "@/lib/errors";

export type ExtractionSummary = {
  extractedFiles: number;
  skippedFiles: number;
  extractedBytes: number;
};

function openZip(buffer: Buffer) {
  return new Promise<ZipFile>((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      { lazyEntries: true, decodeStrings: true, validateEntrySizes: true, strictFileNames: true },
      (error, zipFile) => {
        if (error || !zipFile) reject(error ?? new Error("Unable to open zip"));
        else resolve(zipFile);
      }
    );
  });
}

function isSymlink(entry: Entry) {
  const unixMode = (entry.externalFileAttributes >>> 16) & 0xffff;
  return (unixMode & 0xf000) === 0xa000;
}

function openEntryStream(zip: ZipFile, entry: Entry) {
  return new Promise<NodeJS.ReadableStream>((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error || !stream) reject(error ?? new Error("Unable to read zip entry"));
      else resolve(stream);
    });
  });
}

function safeRelativeName(entryName: string, rootPrefix: string | null) {
  if (!entryName || entryName.includes("\0") || entryName.includes("\\") || entryName.startsWith("/")) {
    throw new ScanError("UNSAFE_ARCHIVE", "仓库压缩包包含不安全路径。", 422);
  }

  const normalized = path.posix.normalize(entryName);
  if (normalized === ".." || normalized.startsWith("../") || /^[A-Za-z]:/.test(normalized)) {
    throw new ScanError("UNSAFE_ARCHIVE", "仓库压缩包包含目录穿越路径。", 422);
  }

  if (!rootPrefix) return normalized;
  if (normalized === rootPrefix || normalized === `${rootPrefix}/`) return "";
  if (!normalized.startsWith(`${rootPrefix}/`)) {
    throw new ScanError("UNSAFE_ARCHIVE", "仓库压缩包包含多个顶层目录。", 422);
  }
  return normalized.slice(rootPrefix.length + 1);
}

export async function safeExtractZip(buffer: Buffer, destination: string): Promise<ExtractionSummary> {
  await mkdir(destination, { recursive: true });
  const zip = await openZip(buffer);

  return new Promise<ExtractionSummary>((resolve, reject) => {
    let rootPrefix: string | null = null;
    let extractedFiles = 0;
    let skippedFiles = 0;
    let extractedBytes = 0;
    let settled = false;

    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      zip.close();
      reject(error instanceof ScanError ? error : new ScanError("UNSAFE_ARCHIVE", "仓库压缩包无法安全解压。", 422));
    };

    zip.on("error", fail);
    zip.on("end", () => {
      if (settled) return;
      settled = true;
      resolve({ extractedFiles, skippedFiles, extractedBytes });
    });

    zip.on("entry", (entry: Entry) => {
      void (async () => {
        if (isSymlink(entry)) {
          skippedFiles += 1;
          zip.readEntry();
          return;
        }

        if (!rootPrefix) {
          rootPrefix = entry.fileName.split("/")[0] || null;
        }
        const relativeName = safeRelativeName(entry.fileName, rootPrefix);
        if (!relativeName) {
          zip.readEntry();
          return;
        }

        const isDirectory = /\/$/.test(entry.fileName);
        if (isDirectory) {
          zip.readEntry();
          return;
        }

        extractedFiles += 1;
        extractedBytes += entry.uncompressedSize;
        if (extractedFiles > SCAN_LIMITS.extractedFiles || extractedBytes > SCAN_LIMITS.extractedBytes) {
          throw new ScanError("ARCHIVE_EXPANSION_LIMIT", "仓库解压后超过 MVP 资源上限。", 413);
        }

        if (entry.uncompressedSize > SCAN_LIMITS.extractedFileBytes) {
          skippedFiles += 1;
          zip.readEntry();
          return;
        }

        const segments = relativeName.split("/").filter(Boolean);
        const target = path.resolve(destination, ...segments);
        const safeRoot = `${path.resolve(destination)}${path.sep}`;
        if (!target.startsWith(safeRoot)) {
          throw new ScanError("UNSAFE_ARCHIVE", "仓库压缩包包含目录穿越路径。", 422);
        }

        await mkdir(path.dirname(target), { recursive: true });
        const input = await openEntryStream(zip, entry);
        await pipeline(input, createWriteStream(target, { flags: "wx", mode: 0o600 }));
        zip.readEntry();
      })().catch(fail);
    });

    zip.readEntry();
  });
}
