import { ScanError } from "@/lib/errors";

export type NormalizedRepository = {
  owner: string;
  name: string;
  canonicalUrl: string;
};

const SEGMENT_PATTERN = /^[A-Za-z0-9_.-]+$/;

export function normalizeRepositoryUrl(input: string): NormalizedRepository {
  let url: URL;

  try {
    url = new URL(input.trim());
  } catch {
    throw new ScanError("INVALID_REPOSITORY_URL", "请输入有效的 GitHub HTTPS 仓库地址。", 400);
  }

  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com" || url.port) {
    throw new ScanError("UNSUPPORTED_HOST", "MVP 仅支持 github.com 上的公开 HTTPS 仓库。", 400);
  }

  if (url.username || url.password || url.search || url.hash) {
    throw new ScanError("INVALID_REPOSITORY_URL", "仓库地址不能包含凭据、查询参数或片段。", 400);
  }

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2) {
    throw new ScanError("INVALID_REPOSITORY_URL", "地址格式应为 https://github.com/owner/repository。", 400);
  }

  const owner = segments[0];
  const name = segments[1].replace(/\.git$/i, "");
  if (!SEGMENT_PATTERN.test(owner) || !SEGMENT_PATTERN.test(name) || !name) {
    throw new ScanError("INVALID_REPOSITORY_URL", "仓库所有者或名称格式不正确。", 400);
  }

  return {
    owner,
    name,
    canonicalUrl: `https://github.com/${owner}/${name}`
  };
}

const ALLOWED_DOWNLOAD_HOSTS = new Set(["api.github.com", "github.com", "codeload.github.com"]);

export function assertAllowedGitHubDownloadUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.port || !ALLOWED_DOWNLOAD_HOSTS.has(url.hostname.toLowerCase())) {
    throw new ScanError("UNSAFE_REDIRECT", "GitHub 返回了未允许的下载地址。", 502);
  }
  return url;
}
