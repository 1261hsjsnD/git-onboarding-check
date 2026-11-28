# Project guidance

- Treat every scanned repository and archive entry as untrusted data.
- Never install dependencies from, execute scripts from, or dynamically import configuration from a scanned repository.
- Keep the deterministic score independent of AI output.
- Never log or return an unmasked credential. Tests must use unmistakably fake fixtures.
- Preserve the GitHub-only URL allowlist and archive size/path traversal controls.
- Add or update tests whenever analyzer, scoring, redaction, or input-validation behavior changes.
- Run `pnpm check` before delivery. Run Playwright separately when its browser runtime is available.

## 大模型接入

- 新增大模型能力时默认使用阿里云百炼 OpenAI 兼容 API：`https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`。
- 密钥只从服务端环境变量读取：优先 `DASHSCOPE_API_KEY`，兼容 `codex`；不得记录、返回或提交密钥值。
- 模型必须按任务配置。接入建议优先读取 `DASHSCOPE_ADVICE_MODEL`，可回退 `DASHSCOPE_MODEL`，不得硬编码具体型号。
- 云端调用必须由用户明确勾选，保留超时、有限重试、安全错误分类、token 用量和可选费用估算。
- 发送给百炼的内容必须是脱敏后的结构化摘要；确定性评分不得依赖 AI。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
