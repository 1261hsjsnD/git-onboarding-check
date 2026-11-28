import { SCAN_LIMITS } from "@/config/limits";
import { ScanError } from "@/lib/errors";
import { assertAllowedGitHubDownloadUrl, type NormalizedRepository } from "@/lib/security/repository-url";
import type { RepositorySummary } from "@/types/scan";

type GitHubRepositoryResponse = {
  full_name?: string;
  html_url?: string;
  private?: boolean;
  default_branch?: string;
  archived?: boolean;
  pushed_at?: string | null;
  license?: { spdx_id?: string | null } | null;
};

type GitHubCommitResponse = {
  sha?: string;
};

const API_VERSION = "2026-03-10";

function githubHeaders(includeAuthentication = true): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "git-onboarding-check/0.1",
    "X-GitHub-Api-Version": API_VERSION
  };

  if (includeAuthentication && process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

function retryAfterFrom(response: Response) {
  const direct = Number(response.headers.get("retry-after"));
  if (Number.isFinite(direct) && direct > 0) return direct;
  const reset = Number(response.headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) {
    return Math.max(1, Math.ceil(reset - Date.now() / 1000));
  }
  return 60;
}

async function assertGitHubResponse(response: Response) {
  if (response.ok || response.status === 302) return;
  if (response.status === 404) {
    throw new ScanError(
      "REPOSITORY_NOT_FOUND_OR_PRIVATE",
      "未找到公开仓库，或仓库当前不可访问。",
      404
    );
  }
  if (response.status === 403 || response.status === 429) {
    throw new ScanError(
      "GITHUB_RATE_LIMITED",
      "GitHub API 暂时限制了请求，请稍后重试。",
      429,
      retryAfterFrom(response)
    );
  }
  throw new ScanError("GITHUB_UNAVAILABLE", `GitHub 请求失败（HTTP ${response.status}）。`, 502);
}

export async function resolveRepository(
  repository: NormalizedRepository,
  signal: AbortSignal
): Promise<RepositorySummary> {
  const base = `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}`;
  const metadataResponse = await fetch(base, {
    headers: githubHeaders(),
    cache: "no-store",
    signal
  });
  await assertGitHubResponse(metadataResponse);
  const metadata = (await metadataResponse.json()) as GitHubRepositoryResponse;

  if (metadata.private || !metadata.default_branch || !metadata.full_name) {
    throw new ScanError("REPOSITORY_NOT_PUBLIC", "该仓库不是可扫描的公开仓库。", 404);
  }

  const commitResponse = await fetch(`${base}/commits/${encodeURIComponent(metadata.default_branch)}`, {
    headers: githubHeaders(),
    cache: "no-store",
    signal
  });
  await assertGitHubResponse(commitResponse);
  const commit = (await commitResponse.json()) as GitHubCommitResponse;
  if (!commit.sha || !/^[0-9a-f]{40}$/i.test(commit.sha)) {
    throw new ScanError("INVALID_GITHUB_RESPONSE", "GitHub 未返回有效的提交版本。", 502);
  }

  return {
    owner: repository.owner,
    name: repository.name,
    canonicalUrl: repository.canonicalUrl,
    defaultBranch: metadata.default_branch,
    commitSha: commit.sha,
    archived: Boolean(metadata.archived),
    license: metadata.license?.spdx_id && metadata.license.spdx_id !== "NOASSERTION" ? metadata.license.spdx_id : null,
    pushedAt: metadata.pushed_at ?? null
  };
}

async function readBoundedResponse(response: Response, signal: AbortSignal) {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > SCAN_LIMITS.compressedBytes) {
    throw new ScanError("ARCHIVE_TOO_LARGE", "仓库压缩包超过 50 MiB 的 MVP 上限。", 413);
  }
  if (!response.body) {
    throw new ScanError("EMPTY_ARCHIVE_RESPONSE", "GitHub 没有返回仓库压缩包。", 502);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    if (signal.aborted) throw signal.reason;
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > SCAN_LIMITS.compressedBytes) {
      await reader.cancel("archive limit exceeded");
      throw new ScanError("ARCHIVE_TOO_LARGE", "仓库压缩包超过 50 MiB 的 MVP 上限。", 413);
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), total);
}

export async function downloadRepositoryArchive(repository: RepositorySummary, signal: AbortSignal) {
  const archiveApi = `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/zipball/${repository.commitSha}`;
  const firstResponse = await fetch(archiveApi, {
    headers: githubHeaders(),
    cache: "no-store",
    redirect: "manual",
    signal
  });
  await assertGitHubResponse(firstResponse);

  let response = firstResponse;
  if (firstResponse.status === 302) {
    const location = firstResponse.headers.get("location");
    if (!location) throw new ScanError("INVALID_GITHUB_RESPONSE", "GitHub 下载响应缺少重定向地址。", 502);
    const safeUrl = assertAllowedGitHubDownloadUrl(location);
    response = await fetch(safeUrl, {
      headers: githubHeaders(false),
      cache: "no-store",
      redirect: "manual",
      signal
    });
  }

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) throw new ScanError("INVALID_GITHUB_RESPONSE", "GitHub 下载重定向不完整。", 502);
    const safeUrl = assertAllowedGitHubDownloadUrl(location);
    response = await fetch(safeUrl, {
      headers: githubHeaders(false),
      cache: "no-store",
      redirect: "error",
      signal
    });
  }

  await assertGitHubResponse(response);
  return readBoundedResponse(response, signal);
}
