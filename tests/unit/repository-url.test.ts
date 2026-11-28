import { describe, expect, it } from "vitest";
import { assertAllowedGitHubDownloadUrl, normalizeRepositoryUrl } from "@/lib/security/repository-url";

describe("normalizeRepositoryUrl", () => {
  it("normalizes a GitHub HTTPS repository URL", () => {
    expect(normalizeRepositoryUrl("https://github.com/OpenAI/openai-node.git")).toEqual({
      owner: "OpenAI",
      name: "openai-node",
      canonicalUrl: "https://github.com/OpenAI/openai-node"
    });
  });

  it.each([
    "http://github.com/openai/openai-node",
    "https://gitlab.com/openai/openai-node",
    "https://user:secret@github.com/openai/openai-node",
    "https://github.com/openai/openai-node/issues",
    "https://github.com/openai/openai-node?ref=main",
    "file:///etc/passwd"
  ])("rejects unsafe or unsupported URL %s", (value) => {
    expect(() => normalizeRepositoryUrl(value)).toThrow();
  });

  it("rejects malformed text and encoded path segments", () => {
    expect(() => normalizeRepositoryUrl("not a URL")).toThrow();
    expect(() => normalizeRepositoryUrl("https://github.com/owner/repo%2Fchild")).toThrow();
  });

  it("allows only official GitHub archive hosts", () => {
    expect(assertAllowedGitHubDownloadUrl("https://codeload.github.com/owner/repo/zip/sha").hostname).toBe("codeload.github.com");
    expect(() => assertAllowedGitHubDownloadUrl("https://github.example.com/owner/repo.zip")).toThrow();
    expect(() => assertAllowedGitHubDownloadUrl("http://github.com/owner/repo.zip")).toThrow();
  });
});
