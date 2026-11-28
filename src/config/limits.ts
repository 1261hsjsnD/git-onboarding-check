export const SCAN_LIMITS = {
  compressedBytes: 50 * 1024 * 1024,
  extractedBytes: 250 * 1024 * 1024,
  extractedFiles: 20_000,
  extractedFileBytes: 10 * 1024 * 1024,
  scannedFileBytes: 1024 * 1024,
  scannedTextBytes: 80 * 1024 * 1024,
  timeoutMs: 90_000,
  findingLimit: 1_000
} as const;

export const RULE_VERSION = "2026.11.1";
