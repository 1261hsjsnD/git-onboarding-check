# RepoReady · Git 接入体检

RepoReady 是一个面向公开 GitHub 仓库的静态接入评估工具。输入仓库 URL 后，它会检查文档、依赖、启动入口、Windows 专用脚本、硬编码绝对路径和敏感信息风险，并给出透明的 0–100 接入就绪度。

## 安全边界

- 只接受 `https://github.com/{owner}/{repository}`。
- 只读取默认分支当前提交，不扫描 Git 历史、Issue、PR 或子模块。
- 不安装目标仓库依赖，不运行目标仓库脚本，不加载目标仓库配置代码。
- 密钥检测结果默认掩码，日志和 API 不返回完整凭据。
- 下载、文件数量、解压体积、文本体积和任务时长均有限制。

## 前置条件

- Windows、macOS 或 Linux。
- Node.js 24 LTS。
- pnpm 11.25.0。
- 访问 GitHub 公共 API 的网络连接。

Docker 仅用于可选的容器构建，不是本地开发前置条件。

## 安装

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env.local
```

公开仓库可以在没有 GitHub Token 的情况下扫描，但会受 GitHub 未认证速率限制。需要更高限额时，仅在服务端设置 `GITHUB_TOKEN`。

## 运行

```powershell
pnpm dev
```

打开 `http://localhost:3000`。生产构建：

```powershell
$env:NEXT_TELEMETRY_DISABLED='1'
pnpm build
pnpm start
```

也可以运行 `scripts/dev.ps1`。

## 测试与质量检查

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e            # Linux/macOS/CI
pnpm test:e2e:windows    # Windows，负责启动并回收本地测试服务器
```

`pnpm check` 依次运行 lint、类型检查、测试和生产构建。核心分析、安全与评分模块的覆盖率门槛为：行/函数/语句 80%，分支 75%。

## 配置

| 环境变量 | 默认值 | 用途 |
|---|---:|---|
| `GITHUB_TOKEN` | 空 | 可选，只用于提高公开 GitHub API 限额 |
| `AI_ADVICE_ENABLED` | `false` | 允许用户勾选并调用可选的百炼 AI 建议 |
| `DASHSCOPE_API_KEY` | 空 | 百炼标准服务端密钥变量，优先读取 |
| `codex` | 空 | 兼容现有环境的密钥变量，仅在标准变量为空时读取 |
| `DASHSCOPE_ADVICE_MODEL` | 空 | 接入建议任务使用的百炼模型，必须按部署配置 |
| `DASHSCOPE_MODEL` | 空 | 可选通用模型回退，不配置具体默认型号 |
| `DASHSCOPE_INPUT_PRICE_PER_MILLION_CNY` | 空 | 可选，输入每百万 token 人民币单价 |
| `DASHSCOPE_OUTPUT_PRICE_PER_MILLION_CNY` | 空 | 可选，输出每百万 token 人民币单价 |
| `SCAN_CONCURRENCY` | `2` | 单实例并发扫描数，最大 4 |
| `SCAN_RESULT_TTL_MINUTES` | `30` | 内存结果保留时间，5–120 分钟 |

AI 默认通过阿里云百炼 OpenAI 兼容 API 的 `/compatible-mode/v1/chat/completions` 接入。服务端优先读取 `DASHSCOPE_API_KEY`，兼容 `codex`，模型由接入建议任务配置而不绑定具体型号。只有用户勾选“附加百炼 AI 建议”且服务端启用后才会调用云端。AI 只接收脱敏后的分数、类别、规则 ID、标题和建议，不接收原始仓库文件、路径片段或凭据；AI 不参与确定性评分。响应中的 token 用量会进入报告，配置单价后同时记录预估费用。

## 架构

```text
浏览器 → Next.js API → GitHub URL 白名单 → GitHub ZIP
                                      ↓
                              安全解压与文本枚举
                                      ↓
 README / 依赖 / 启动 / Windows / 路径 / Secretlint
                                      ↓
                  确定性评分 → 内存结果 → 可视化页面
```

扫描是单实例内存任务。结果默认保留 30 分钟，服务重启后不会恢复。详细设计见 `docs/architecture.md`、`docs/scoring.md` 和 `docs/security.md`。

## 仓库更新跟踪设计

> 本节是后续版本设计，当前 MVP 尚未实现自动跟踪和增量重算。

### 怎么发现更新

- 首选 GitHub App/Webhook 订阅默认分支的 `push` 事件，以仓库 ID、分支和 delivery ID 作为幂等键。
- 对无法安装 Webhook 的公开仓库，使用定时任务调用 GitHub Repository/Commit API，比较已保存的默认分支 HEAD SHA。
- 轮询请求保存并复用 `ETag`，发送 `If-None-Match`；收到 `304 Not Modified` 时不下载仓库、不创建新报告。
- 默认分支改名、仓库归档或仓库转为不可访问时，同样生成状态事件，但不覆盖最后一份成功报告。

### 怎么避免全量重算

1. 报告缓存键使用 `repositoryId + commitSha + ruleVersion`。commit 和规则版本都未变化时直接复用报告。
2. HEAD 变化时调用 GitHub Compare/Tree API 获取变更路径，并保存每个文件的 blob SHA。
3. 按路径将变更路由到受影响的分析器：例如 README 只触发文档分析，依赖清单触发依赖和启动分析，脚本或任意文本变更触发路径与敏感信息分析。
4. 未变化文件复用按 `blobSha + analyzerVersion` 缓存的分析结果；重新汇总所有文件结果后，评分器始终重新计算。
5. 出现 force-push、比较结果截断、规则版本升级、根配置大范围变化或缓存缺失时，自动回退到固定 commit 的全量扫描。

这种设计优先保证报告正确性：增量条件不确定时宁可全量重算，不生成来源不明的混合结果。

### 报告如何标注 commit

- 每份报告保存仓库 ID、默认分支、完整 40 位 commit SHA、扫描时间、规则版本和触发方式。
- 页面显示短 SHA，并提供指向 GitHub 对应 commit 的链接；API 返回完整 SHA。
- 扫描始终下载该 SHA 对应的不可变 ZIP。即使扫描期间默认分支再次更新，报告仍明确归属于开始扫描时解析出的 commit。
- 新 HEAD 出现后，旧报告标记为 `superseded`；尚未完成新扫描时标记为“可能已过期”，但仍允许查看最后成功结果。

### 失败或限流时怎么兜底

- GitHub 返回 `Retry-After` 或 `X-RateLimit-Reset` 时按服务端时间排队重试，并加入指数退避和随机抖动，避免重试风暴。
- Webhook delivery ID 和目标 commit SHA 保证重试幂等；同一 commit 不创建重复任务。
- 更新扫描失败时保留最后一份成功报告，显示失败原因、最后成功 commit、当前已知 HEAD 和下次重试时间，绝不把旧报告伪装成最新报告。
- Compare API 失败或结果不完整时降级为全量扫描；全量扫描仍失败时只更新任务状态，不覆盖成功报告。
- 长期限流时降低轮询频率，并优先处理用户主动查看或默认分支发生变化的仓库。

实现持久更新跟踪时，应把当前进程内任务和结果迁移到持久队列、数据库和对象存储，以支持跨实例幂等、重试与历史报告。

## API

- `POST /api/v1/scans`：创建任务。
- `GET /api/v1/scans/{scanId}`：读取状态和结果。
- `GET /api/v1/scans/{scanId}/findings`：分页筛选风险。
- `DELETE /api/v1/scans/{scanId}`：取消或清除任务。
- `GET /api/health`：健康检查和规则版本。

错误响应采用 `application/problem+json`。

## 资源上限

| 项目 | 上限 |
|---|---:|
| API 请求体 | 4 KiB |
| 下载压缩包 | 50 MiB |
| 解压总体积 | 250 MiB |
| 文件数量 | 20,000 |
| 单个提取文件 | 10 MiB |
| 单个扫描文本 | 1 MiB |
| 扫描文本总量 | 80 MiB |
| 单任务时间 | 90 秒 |

超过上限时任务会明确失败，不生成误导性的“完整”评分。

## 提交材料

- `SUBMISSION.md`：需求对照、运行方式、验证证据和提交前检查。
- `AI_USAGE.md`：AI 工具、提示词示例、验证方式及 AI 错误纠正记录。
- `VERIFICATION.md`：按原始功能、补充交付要求和百炼接入约束逐项记录验收状态与证据。
