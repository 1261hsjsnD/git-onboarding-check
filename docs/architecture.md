# 架构说明

## 模块边界

1. Web 与 API：Next.js App Router 和 Route Handlers。
2. 输入边界：严格的 GitHub HTTPS URL 解析，不接受任意 URL。
3. GitHub 客户端：获取公开仓库元数据、默认分支提交 SHA 和固定提交 ZIP。
4. 安全归档：校验官方重定向域名，流式限制下载，拒绝目录穿越，跳过符号链接。
5. 分析器：每个分析器只接收内存文本和规范化相对路径。
6. 评分器：固定权重、扣分明细和风险封顶规则。
7. 任务存储：进程内 Map、并发队列、AbortController 和 TTL。

## 扫描生命周期

```text
queued → fetching → analyzing → scoring → complete
                                 └──────→ failed
任意非终态 ────────────────────────────→ cancelled
```

API 先返回 `202`，浏览器轮询任务状态。任务运行在长驻 Node 进程中，因此部署目标必须支持持久服务器进程；短时 Serverless Function 不在支持范围内。

## 规模演进

以下任一条件出现时，应把队列和结果移出进程：

- 需要两个以上应用实例。
- 需要跨重启保留报告。
- 需要超过 30 分钟的历史查询。
- 单仓库体积或并发量超过当前 MVP 上限。

建议演进为 Redis 队列、独立 Worker、PostgreSQL 元数据和对象存储报告。当前 API 的任务/结果边界可保留。

## AI 边界

AI 是可选的后处理适配器，默认通过阿里云百炼 OpenAI 兼容 `/chat/completions` 接口调用。密钥优先读取 `DASHSCOPE_API_KEY` 并兼容 `codex`；模型由任务级环境变量配置，不绑定具体型号。适配器只接收脱敏风险摘要并返回经本地 Schema 校验的结构化建议，失败时退回确定性建议。报告记录 token 用量，配置单价时同时计算预估人民币费用。不存在向量检索、RAG、自主代理、工具调用或长期记忆。
