import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { analyzeSecrets } from "@/lib/analyzers/secrets";
import { collectSourceFiles } from "@/lib/scan/collect-files";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("secret analyzer", () => {
  it("finds requested patterns and never returns the raw credential", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "repo-ready-secret-"));
    tempDirs.push(root);
    await mkdir(path.join(root, "src"));
    const openAi = `sk-${"A".repeat(24)}`;
    const bearer = `Bearer ${"b".repeat(24)}`;
    const github = `ghp_${"c".repeat(36)}`;
    await writeFile(path.join(root, ".env"), "DATABASE_PASSWORD=not-a-production-value\n", "utf8");
    await writeFile(
      path.join(root, "src", "auth.ts"),
      `const key = "${openAi}";\nconst auth = "${bearer}";\nconst github = "${github}";\n`,
      "utf8"
    );
    const context = await collectSourceFiles(root, new AbortController().signal);
    const result = await analyzeSecrets(context);
    const serialized = JSON.stringify(result);
    expect(result.findings.some((finding) => finding.ruleId === "secret.tracked-dotenv")).toBe(true);
    expect(result.findings.some((finding) => finding.ruleId === "secret.bearer-literal")).toBe(true);
    expect(serialized).not.toContain(openAi);
    expect(serialized).not.toContain("b".repeat(24));
    expect(serialized).not.toContain(github);
  }, 30_000);
});
