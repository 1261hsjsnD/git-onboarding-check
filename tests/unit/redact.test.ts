import { describe, expect, it } from "vitest";
import { lineSnippet, redactText } from "@/lib/security/redact";

describe("redaction", () => {
  it("masks API and bearer values", () => {
    const openAi = `sk-${"A".repeat(24)}`;
    const bearer = `Bearer ${"b".repeat(24)}`;
    const output = redactText(`key=${openAi} authorization=${bearer}`);
    expect(output).not.toContain(openAi);
    expect(output).not.toContain("b".repeat(24));
    expect(output).toContain("***");
  });

  it("returns only the selected redacted line", () => {
    const value = `AKID${"Z".repeat(16)}`;
    expect(lineSnippet(`safe\nTOKEN=${value}\nend`, 2)).toBe("TOKEN=***");
  });

  it("masks a complete private key block and truncates long text", () => {
    const privateKey = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----";
    expect(redactText(privateKey)).toBe("***");
    expect(redactText("x".repeat(300), 20)).toHaveLength(20);
  });
});
