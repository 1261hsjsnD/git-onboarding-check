import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ZipFile } from "yazl";
import { safeExtractZip } from "@/lib/archive/safe-extract";

const tempDirs: string[] = [];

async function zip(entries: Record<string, string>) {
  const archive = new ZipFile();
  for (const [name, content] of Object.entries(entries)) archive.addBuffer(Buffer.from(content), name);
  archive.end();
  const chunks: Buffer[] = [];
  for await (const chunk of archive.outputStream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("safeExtractZip", () => {
  it("extracts a normal GitHub-style archive and strips the root folder", async () => {
    const destination = await mkdtemp(path.join(os.tmpdir(), "repo-ready-test-"));
    tempDirs.push(destination);
    const result = await safeExtractZip(await zip({ "owner-repo-sha/README.md": "hello" }), destination);
    expect(result.extractedFiles).toBe(1);
    expect(await readFile(path.join(destination, "README.md"), "utf8")).toBe("hello");
  });

  it("rejects a mutated directory traversal entry", async () => {
    const destination = await mkdtemp(path.join(os.tmpdir(), "repo-ready-test-"));
    tempDirs.push(destination);
    const archive = await zip({ "root/aa/evil.txt": "bad" });
    const original = Buffer.from("root/aa/evil.txt");
    const replacement = Buffer.from("root/../evil.txt");
    let cursor = 0;
    while ((cursor = archive.indexOf(original, cursor)) >= 0) {
      replacement.copy(archive, cursor);
      cursor += replacement.length;
    }
    await expect(safeExtractZip(archive, destination)).rejects.toMatchObject({ code: "UNSAFE_ARCHIVE" });
  });

  it("rejects archives with multiple root folders", async () => {
    const destination = await mkdtemp(path.join(os.tmpdir(), "repo-ready-test-"));
    tempDirs.push(destination);
    const archive = await zip({ "root-a/a.txt": "a", "root-b/b.txt": "b" });
    await expect(safeExtractZip(archive, destination)).rejects.toMatchObject({ code: "UNSAFE_ARCHIVE" });
  });
});
