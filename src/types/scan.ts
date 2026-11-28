export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type FindingCategory =
  | "documentation"
  | "dependencies"
  | "startup"
  | "windows"
  | "paths"
  | "secrets";

export type Confidence = "high" | "medium" | "low";

export type Finding = {
  id: string;
  category: FindingCategory;
  severity: Severity;
  confidence: Confidence;
  ruleId: string;
  title: string;
  description: string;
  recommendation: string;
  path?: string;
  line?: number;
  column?: number;
  snippet?: string;
};

export type ScoreDimensionKey =
  | "documentation"
  | "dependencies"
  | "startup"
  | "portability"
  | "security";

export type ScoreDimension = {
  key: ScoreDimensionKey;
  label: string;
  score: number;
  maxScore: number;
  deductions: string[];
};

export type ScoreGrade = "A" | "B" | "C" | "D";

export type ScoreSummary = {
  total: number;
  grade: ScoreGrade;
  label: string;
  dimensions: ScoreDimension[];
  caps: string[];
};

export type WindowsScript = {
  path: string;
  extension: ".bat" | ".cmd" | ".ps1" | ".vbs";
  hasPortableAlternative: boolean;
};

export type RepositoryInventory = {
  readmePath: string | null;
  manifests: string[];
  lockfiles: string[];
  runtimeFiles: string[];
  startupCommands: string[];
  windowsScripts: WindowsScript[];
  scannedFiles: number;
  scannedBytes: number;
  skippedFiles: number;
};

export type RepositorySummary = {
  owner: string;
  name: string;
  canonicalUrl: string;
  defaultBranch: string;
  commitSha: string;
  archived: boolean;
  license: string | null;
  pushedAt: string | null;
};

export type AdviceItem = {
  priority: "P0" | "P1" | "P2" | "P3";
  title: string;
  action: string;
  reason: string;
};

export type AiAdviceErrorCode =
  | "not_configured"
  | "authentication"
  | "rate_limit"
  | "timeout"
  | "invalid_response"
  | "provider_unavailable"
  | "provider_error";

export type AiUsageRecord = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostCny: number | null;
};

export type AiAdviceState =
  | { status: "disabled" }
  | { status: "unavailable"; errorCode: AiAdviceErrorCode; reason: string }
  | {
      status: "available";
      provider: "aliyun-bailian";
      model: string;
      items: AdviceItem[];
      usage: AiUsageRecord | null;
    };

export type ScanResult = {
  repository: RepositorySummary;
  scannedAt: string;
  durationMs: number;
  ruleVersion: string;
  coverage: {
    status: "complete";
    note: string;
  };
  score: ScoreSummary;
  findings: Finding[];
  inventory: RepositoryInventory;
  advice: AdviceItem[];
  aiAdvice: AiAdviceState;
};

export type ScanJobStatus = "queued" | "fetching" | "analyzing" | "scoring" | "complete" | "failed" | "cancelled";

export type ScanJobError = {
  code: string;
  message: string;
  retryAfterSeconds?: number;
};

export type ScanJob = {
  id: string;
  repositoryUrl: string;
  status: ScanJobStatus;
  progress: number;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  aiAdviceRequested: boolean;
  result?: ScanResult;
  error?: ScanJobError;
};

export type SourceFile = {
  absolutePath: string;
  relativePath: string;
  size: number;
  content: string;
};

export type AnalysisContext = {
  rootDir: string;
  files: SourceFile[];
  skippedFiles: number;
  scannedBytes: number;
};

export type AnalyzerScore = {
  score: number;
  maxScore: number;
  deductions: string[];
};

export type AnalyzerOutput<T = Record<string, never>> = {
  findings: Finding[];
  score?: AnalyzerScore;
  data: T;
};
