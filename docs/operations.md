# 运行与运维

## 本地启动

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

## 生产启动

```powershell
$env:NEXT_TELEMETRY_DISABLED='1'
pnpm build
pnpm start
```

建议由反向代理终止 TLS，并把扫描服务限制为单个长驻 Node 实例。多实例部署前必须外置任务队列和结果存储。

## 健康检查

`GET /api/health` 返回服务时间和规则版本。正常响应不代表 GitHub 或可选 AI 服务可用。

## 日志

允许记录：任务 ID、规范化仓库地址、提交 SHA、状态、计数、耗时、公开错误码。

禁止记录：GitHub/OpenAI Token、扫描到的原始密钥、完整 `.env` 内容、未脱敏代码片段。

## 回滚

该应用没有数据库迁移。回滚到上一构建产物并重启即可；进程内进行中的任务会丢失，调用方应重新提交。
