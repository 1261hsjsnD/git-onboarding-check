import { describe, expect, it } from "vitest";
import { readBoundedJson, RequestBodyTooLargeError } from "@/lib/http/body";

describe("bounded JSON request reader", () => {
  it("parses a small JSON body", async () => {
    const request = new Request("https://example.test/api", {
      method: "POST",
      body: JSON.stringify({ repositoryUrl: "https://github.com/openai/openai-node" })
    });
    await expect(readBoundedJson(request, 4_096)).resolves.toMatchObject({
      repositoryUrl: "https://github.com/openai/openai-node"
    });
  });

  it("rejects a body above the byte limit", async () => {
    const request = new Request("https://example.test/api", {
      method: "POST",
      body: JSON.stringify({ repositoryUrl: `https://github.com/${"a".repeat(5_000)}` })
    });
    await expect(readBoundedJson(request, 4_096)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
  });
});
