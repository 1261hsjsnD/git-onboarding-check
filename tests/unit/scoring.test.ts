import { describe, expect, it } from "vitest";
import { createFinding } from "@/lib/finding";
import { calculateScore } from "@/lib/scoring/score";

const full = { score: 25, maxScore: 25, deductions: [] };
const dependencyFull = { score: 20, maxScore: 20, deductions: [] };
const startupFull = { score: 20, maxScore: 20, deductions: [] };

describe("calculateScore", () => {
  it("returns 100 for a clean complete repository", () => {
    expect(
      calculateScore({ documentation: full, dependencies: dependencyFull, startup: startupFull, pathFindingCount: 0, unsupportedWindowsScripts: 0, findings: [] }).total
    ).toBe(100);
  });

  it("caps a repository with a critical secret at 39", () => {
    const finding = createFinding({
      category: "secrets",
      severity: "critical",
      confidence: "high",
      ruleId: "secret.private-key-block",
      title: "Private key",
      description: "risk",
      recommendation: "rotate"
    });
    const score = calculateScore({ documentation: full, dependencies: dependencyFull, startup: startupFull, pathFindingCount: 0, unsupportedWindowsScripts: 0, findings: [finding] });
    expect(score.total).toBe(39);
    expect(score.caps[0]).toContain("39");
  });

  it("deducts portability points with a bounded path penalty", () => {
    const score = calculateScore({ documentation: full, dependencies: dependencyFull, startup: startupFull, pathFindingCount: 100, unsupportedWindowsScripts: 2, findings: [] });
    expect(score.dimensions.find((item) => item.key === "portability")?.score).toBe(2);
  });

  it("caps multiple high secret findings at 59 and deducts tracked dotenv", () => {
    const findings = ["secret.tracked-dotenv", "secret.bearer-literal"].map((ruleId) =>
      createFinding({
        category: "secrets",
        severity: "high",
        confidence: "high",
        ruleId,
        title: ruleId,
        description: "risk",
        recommendation: "remove"
      })
    );
    const score = calculateScore({ documentation: full, dependencies: dependencyFull, startup: startupFull, pathFindingCount: 0, unsupportedWindowsScripts: 0, findings });
    expect(score.total).toBe(59);
    expect(score.dimensions.find((item) => item.key === "security")?.score).toBe(6);
  });
});
