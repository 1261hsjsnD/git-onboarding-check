import { expect, test } from "@playwright/test";

test("shows the repository assessment entry point", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /接手一个仓库前/ })).toBeVisible();
  await expect(page.getByLabel("公开 GitHub 仓库地址")).toBeVisible();
  await expect(page.getByRole("button", { name: /开始体检/ })).toBeVisible();
  await expect(page.getByText(/附加百炼 AI 建议/)).toBeVisible();
});

test("renders the score, risks and Bailian advice after a completed scan", async ({ page }) => {
  await page.route("**/api/v1/scans", async (route) => {
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ scanId: "e2e-scan", statusUrl: "/api/v1/scans/e2e-scan" })
    });
  });
  await page.route("**/api/v1/scans/e2e-scan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "e2e-scan",
        repositoryUrl: "https://github.com/example/repository",
        status: "complete",
        progress: 100,
        createdAt: "2026-11-28T00:00:00.000Z",
        updatedAt: "2026-11-28T00:00:01.000Z",
        expiresAt: "2026-11-28T00:30:00.000Z",
        aiAdviceRequested: true,
        result: {
          repository: {
            owner: "example",
            name: "repository",
            canonicalUrl: "https://github.com/example/repository",
            defaultBranch: "main",
            commitSha: "0123456789abcdef0123456789abcdef01234567",
            archived: false,
            license: "MIT",
            pushedAt: "2026-11-28T00:00:00.000Z"
          },
          scannedAt: "2026-11-28T00:00:01.000Z",
          durationMs: 1_000,
          ruleVersion: "e2e",
          coverage: { status: "complete", note: "默认分支固定提交快照。" },
          score: {
            total: 78,
            grade: "B",
            label: "基本就绪",
            dimensions: [
              { key: "documentation", label: "文档", score: 20, maxScore: 25, deductions: [] },
              { key: "dependencies", label: "依赖", score: 18, maxScore: 20, deductions: [] },
              { key: "startup", label: "启动", score: 15, maxScore: 20, deductions: [] },
              { key: "portability", label: "可移植性", score: 15, maxScore: 15, deductions: [] },
              { key: "security", label: "安全", score: 10, maxScore: 20, deductions: [] }
            ],
            caps: []
          },
          findings: [
            {
              id: "risk-1",
              category: "secrets",
              severity: "high",
              confidence: "high",
              ruleId: "secret.tracked-dotenv",
              title: "环境变量文件已入库",
              description: "测试风险描述",
              recommendation: "移除文件并轮换凭据。",
              path: ".env"
            }
          ],
          inventory: {
            readmePath: "README.md",
            manifests: ["package.json"],
            lockfiles: ["pnpm-lock.yaml"],
            runtimeFiles: [".nvmrc"],
            startupCommands: ["pnpm dev"],
            windowsScripts: [],
            scannedFiles: 12,
            scannedBytes: 24_576,
            skippedFiles: 2
          },
          advice: [
            { priority: "P1", title: "移除环境文件", action: "从版本控制移除 .env。", reason: "降低凭据泄露风险。" }
          ],
          aiAdvice: {
            status: "available",
            provider: "aliyun-bailian",
            model: "task-configured-model",
            items: [
              { priority: "P1", title: "轮换凭据", action: "立即轮换已暴露凭据。", reason: "环境文件存在泄漏风险。" }
            ],
            usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150, estimatedCostCny: 0.001 }
          }
        }
      })
    });
  });

  await page.goto("/");
  await page.getByLabel("公开 GitHub 仓库地址").fill("https://github.com/example/repository");
  await page.getByRole("button", { name: /开始体检/ }).click();
  await expect(page.getByRole("heading", { name: "example / repository" })).toBeVisible();
  await expect(page.getByLabel("接入就绪度 78 分，等级 B")).toBeVisible();
  await expect(page.getByText("环境变量文件已入库")).toBeVisible();
  await expect(page.getByText(/AI 补充 · 阿里云百炼 · task-configured-model/)).toBeVisible();
  await expect(page.getByText(/本次用量 150 tokens · 预估 ¥0.001000/)).toBeVisible();
});
