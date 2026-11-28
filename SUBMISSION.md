# RepoReady 提交说明

> GitHub 仓库地址：`https://github.com/1261hsjsnD/git-onboarding-check`
>
> 正式提交时请直接提供以上完整 URL，不要只提供压缩包、截图或本地路径。

## 项目简介

RepoReady 是一个公开 GitHub 仓库“接入体检”工具。用户输入仓库地址后，系统读取默认分支的固定 commit 快照，在不执行目标代码、不安装目标依赖的前提下，生成接入就绪度评分、维度得分、主要风险和整改建议。

## 核心功能对照

| 要求 | 实现 |
|---|---|
| Web 页面输入公开 Git 仓库 | 提供中文响应式页面；MVP 支持 `github.com` 公开 HTTPS 仓库 |
| README 完整度 | 检查安装、配置、启动、测试等关键说明 |
| 依赖清单完整度 | 识别常见 manifest、lockfile 和运行时版本文件 |
| 启动脚本完整度 | 分析 package scripts、Makefile、Dockerfile 和 README 启动命令 |
| Windows 专用脚本 | 识别 `.bat`、`.cmd`、`.ps1`、`.vbs` 及跨平台替代入口 |
| 硬编码路径 | 检测盘符路径、UNC、`/Users/`、`/home/` 和常见系统绝对路径 |
| 密钥与敏感信息 | 使用 Secretlint 与补充规则检测 API Key、Bearer、AWS 标识、私钥和 `.env` 入库 |
| 可视化结果 | 展示总分仪表、维度条形图、风险分布、资产清单和可筛选风险表 |
| 接入就绪度评分 | 0–100 分；覆盖文档、依赖、启动、可移植性和安全五个维度 |
| 主要风险清单 | 包含严重度、置信度、规则、文件位置、脱敏片段和整改建议 |
| AI 加分项 | 可选阿里云百炼 OpenAI 兼容结构化建议；模型按任务配置，AI 不改变确定性评分，失败时自动降级 |

## 运行方式

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

打开 `http://localhost:3000`，输入例如：

```text
https://github.com/octocat/Hello-World
```

## 验证证据

以下结果均为实际执行结果，而非仅根据代码推断：

- ESLint、TypeScript 和 Next.js 生产构建通过。
- 33 项单元与集成测试通过。
- 覆盖率：语句 90.99%、分支 80.13%、函数 96.34%、行 94.35%。
- Chromium 页面 E2E 通过，Windows 测试服务器能够正确回收。
- 生产依赖审计未发现已知漏洞。
- 从最终项目目录真实扫描 `octocat/Hello-World` 成功：43 分、D 级、14 条风险、1 个文本文件。
- API 返回结果未出现测试所覆盖的原始凭据格式。

复现质量检查：

```powershell
pnpm check
pnpm test:coverage
pnpm exec playwright install chromium
pnpm test:e2e:windows
```

## 安全与范围边界

- 只接受 GitHub HTTPS 仓库地址，并校验 GitHub 下载重定向域名。
- 按不可变 commit SHA 下载 ZIP，不执行、导入或安装目标仓库代码。
- 限制请求体、压缩包、解压体积、文件数量、文本体积、并发和任务时长。
- 敏感信息在进入 API、日志和可选 AI 建议之前经过掩码与二次脱敏。
- 当前只分析默认分支当前快照，不覆盖 Git 历史、Issue、PR 和子模块。

## 尚未验证的可选能力

- Dockerfile 已提供，但本次开发机 Docker daemon 未运行，因此未执行实际镜像构建。
- 百炼在线调用需要同时配置服务端密钥与任务模型；未满足配置时明确降级，确定性评分和本地建议不依赖该能力。

## 附加材料

- `AI_USAGE.md`：AI 工具使用方式、验证方法和一次已发现的 AI 错误记录。
- `VERIFICATION.md`：逐项需求验收结果、证据与尚未验证事项。
- `README.md`：“仓库更新跟踪设计”说明增量更新方案及失败兜底。
- `docs/architecture.md`：架构与演进边界。
- `docs/security.md`：威胁模型与安全控制。
- `docs/scoring.md`：评分规则。

## 发布检查

1. 公开仓库地址为 `https://github.com/1261hsjsnD/git-onboarding-check`。
2. 本地 `main` 分支已推送到 `origin/main`。
3. GitHub Actions 已从干净 checkout 完成依赖安装、Lint、类型检查、覆盖率、生产构建和 Chromium E2E。
4. 最终提交消息中直接粘贴完整 GitHub 仓库地址。
