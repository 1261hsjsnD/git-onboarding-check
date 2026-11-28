# RepoReady 逐项验收记录

验收日期：2026-11-28（Asia/Shanghai）

状态定义：

- **passed**：已执行或直接核验，并有证据。
- **failed**：执行或检查时发现缺陷。
- **not executed**：本次明确不在执行范围。
- **unable to verify**：由于环境、权限、配置或外部服务缺失而无法验证。

## 审查发现

### P2 — 百炼真实模型调用尚未执行

- 状态：**unable to verify**
- 证据：环境中存在密钥变量，但没有配置 `DASHSCOPE_ADVICE_MODEL` 或 `DASHSCOPE_MODEL`；测试过程没有读取或打印密钥值。
- 已验证部分：请求固定发往 `/compatible-mode/v1/chat/completions`；`DASHSCOPE_API_KEY` 优先于 `codex`；模型取自任务配置；发送体不含文件路径或代码片段；结果不含密钥；错误可分类并安全降级。
- 影响：不能声称已完成百炼在线模型响应的真实验收。
- 建议：配置一个明确批准的任务模型后，勾选 AI 建议执行一次低成本测试，并核对 token 用量与费用记录。

### P3 — Docker 镜像未实际构建

- 状态：**unable to verify**
- 证据：开发机 Docker daemon 不可用。
- 影响：不影响本地 Node.js 核心功能，但容器交付仍需在有 Docker daemon 的环境执行 `docker build`。

## 原始功能需求逐项验证

| # | 需求 | 状态 | 验证证据 |
|---:|---|---|---|
| 1 | 提供 Web 页面 | **passed** | Chromium E2E 可见标题、GitHub URL 输入框、开始按钮和百炼 AI 开关。 |
| 2 | 输入公开 Git 仓库，至少支持 GitHub | **passed** | 从最终目录真实扫描 `https://github.com/octocat/Hello-World` 成功；URL 单测拒绝 HTTP、GitLab、带凭据、额外路径、查询参数和 `file:`。 |
| 3 | README 完整度 | **passed** | 单测覆盖完整 README 得 25 分、缺失 README 和不完整 README 风险。 |
| 4 | 依赖清单完整度 | **passed** | 单测覆盖 manifest、lockfile、runtime 文件、缺少清单及可复现性缺口。 |
| 5 | 启动脚本完整度 | **passed** | 单测覆盖 package scripts、示例配置、缺少启动命令和不可用入口。 |
| 6 | Windows 专用脚本 | **passed** | 单测识别 `.ps1`、`.cmd`，并验证有无跨平台替代入口时的不同结论；实现同时支持 `.bat`、`.vbs`。 |
| 7 | 硬编码路径 | **passed** | 单测命中 `C:\Users\...`、`/Users/...`、`/home/...`、`/var/lib/...`，并忽略示例占位符。 |
| 8 | 密钥与敏感信息 | **passed** | 集成测试命中 `sk-`、Bearer、GitHub Token、`.env`，并断言序列化结果不含原始值；评分测试覆盖私钥 Critical 封顶。 |
| 9 | 可视化展示 | **passed** | 第二项 Chromium E2E 验证结果页显示 78 分仪表、五维得分、风险项、接入资产和百炼建议。 |
| 10 | 接入就绪度评分 | **passed** | 单测验证干净仓库 100 分、Critical 封顶 39、多项 High 封顶 59、路径扣分有上限。 |
| 11 | 主要风险清单 | **passed** | E2E 验证风险标题渲染；代码直接核验严重度、置信度、规则、文件位置、脱敏片段和建议字段。 |
| 12 | AI 接入建议加分项 | **passed（协议级）** | 5 项百炼适配器测试覆盖端点、密钥优先级、任务模型、脱敏、结构校验、用量与费用；真实模型调用见 P2。 |

## 补充交付要求逐项验证

| # | 要求 | 状态 | 验证证据 |
|---:|---|---|---|
| 1 | 核心功能可以跑通 | **passed** | 真实 GitHub 扫描完成：43 分、D 级、14 条风险、1 个文本文件；AI 缺配置时报告仍完成。 |
| 2 | 技术栈不限，可使用 AI Coding | **passed** | Next.js、TypeScript、Secretlint、Vitest、Playwright；AI 使用与人工验证方式记录在 `AI_USAGE.md`。 |
| 3 | 提交时直接提供 GitHub 地址 | **passed** | 公开仓库地址为 `https://github.com/1261hsjsnD/git-onboarding-check`，本地 `main` 推送至 `origin/main`。 |
| 4 | 提供 AI 使用说明及至少一条纠错记录 | **passed** | `AI_USAGE.md` 记录了 AI 将 `score.total` 错写成 `score.overall`、导致验收分数为空的直观错误，以及发现和修复过程。 |
| 5 | README 说明更新跟踪设计 | **passed** | README 已说明 Webhook/ETag 发现更新、blob SHA 增量缓存、commit 标注、force-push/截断回退、限流与失败兜底。 |

## 百炼接入约束逐项验证

| # | 约束 | 状态 | 验证证据 |
|---:|---|---|---|
| 1 | 服务商为阿里云百炼 | **passed** | 适配器固定 Base URL 为 `https://dashscope.aliyuncs.com/compatible-mode/v1`。 |
| 2 | 使用 OpenAI 兼容 `/chat/completions` | **passed** | Mock transport 捕获实际 SDK 请求 URL，严格等于百炼 `/compatible-mode/v1/chat/completions`。 |
| 3 | 优先 `DASHSCOPE_API_KEY`，兼容 `codex` | **passed** | 单测验证标准变量优先和标准变量为空时的回退；密钥不进入结果。 |
| 4 | 模型按任务配置，不绑定型号 | **passed** | 优先读取 `DASHSCOPE_ADVICE_MODEL`，可回退 `DASHSCOPE_MODEL`；代码和 `.env.example` 均没有具体模型默认值。 |
| 5 | 明确确认后才调用云端 | **passed** | 页面必须由用户勾选；服务端还要求 `AI_ADVICE_ENABLED=true`。 |
| 6 | 超时、有限重试和错误分类 | **passed** | 15 秒超时、最多 2 次 SDK 重试；认证、限流、超时、无效响应、服务不可用分别分类。 |
| 7 | 用量与费用记录 | **passed** | 报告记录 prompt/completion/total tokens；配置每百万 token 单价后计算并展示预估人民币费用。 |
| 8 | 不发送源码或凭据 | **passed** | 仅发送分数与脱敏风险摘要；单测断言路径、片段和密钥不在请求或返回结果中。 |

## 执行记录

| 检查 | 状态 | 结果 |
|---|---|---|
| `pnpm lint` | **passed** | 0 error，0 warning |
| `pnpm typecheck` | **passed** | TypeScript 无错误 |
| `pnpm test` | **passed** | 8 个测试文件、33 项测试通过 |
| `pnpm test:coverage` | **passed** | 语句 90.99%、分支 80.13%、函数 96.34%、行 94.35% |
| `pnpm build` | **passed** | Next.js 生产构建成功，页面与 4 个 API 路由生成成功 |
| `pnpm test:e2e:windows` | **passed** | 2 项 Chromium E2E 通过，测试服务正常回收 |
| `pnpm audit --prod` | **passed** | 未发现已知生产依赖漏洞 |
| 真实公开仓库扫描 | **passed** | `octocat/Hello-World` 扫描完成，环境密钥未出现在响应中 |
| GitHub 公开交付 | **passed** | `main` 已推送到 `https://github.com/1261hsjsnD/git-onboarding-check`，远端与本地提交一致 |
| GitHub Actions | **passed** | `verify` 与 `e2e` 均通过，覆盖依赖安装、Lint、类型检查、覆盖率、生产构建和 Chromium E2E |
| 百炼真实模型调用 | **unable to verify** | 缺少任务模型配置，没有猜测型号或发起可能计费的调用 |
| Docker 构建 | **unable to verify** | Docker daemon 不可用 |

## 总结

核心仓库体检功能、百炼协议适配和 GitHub 公开交付均已通过验证，没有发现 P0/P1 核心功能缺陷。若需要宣称百炼在线调用已通过，还需提供任务模型配置并执行一次明确授权的真实调用。
