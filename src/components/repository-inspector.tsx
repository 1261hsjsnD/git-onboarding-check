"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { DimensionBars } from "@/components/dimension-bars";
import { FindingsTable } from "@/components/findings-table";
import { RiskSummary } from "@/components/risk-summary";
import { ScanProgress } from "@/components/scan-progress";
import { ScoreGauge } from "@/components/score-gauge";
import type { ScanJob } from "@/types/scan";

type SubmitResponse = { scanId: string; statusUrl: string };

export function RepositoryInspector() {
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [aiAdvice, setAiAdvice] = useState(false);
  const [job, setJob] = useState<ScanJob | null>(null);
  const [statusUrl, setStatusUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!statusUrl || !job || ["complete", "failed", "cancelled"].includes(job.status)) return;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(statusUrl, { cache: "no-store" });
        if (!response.ok) throw new Error("无法读取扫描状态。");
        setJob((await response.json()) as ScanJob);
      } catch (pollError) {
        setError(pollError instanceof Error ? pollError.message : "无法读取扫描状态。");
      }
    }, 1_200);
    return () => window.clearTimeout(timer);
  }, [job, statusUrl]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setJob(null);
    setStatusUrl(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/v1/scans", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({ repositoryUrl, aiAdvice })
      });
      const payload = (await response.json()) as SubmitResponse & { detail?: string };
      if (!response.ok) throw new Error(payload.detail || "无法创建扫描任务。");
      setStatusUrl(payload.statusUrl);
      const statusResponse = await fetch(payload.statusUrl, { cache: "no-store" });
      if (!statusResponse.ok) throw new Error("无法读取扫描任务。");
      setJob((await statusResponse.json()) as ScanJob);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "无法创建扫描任务。");
    } finally {
      setSubmitting(false);
    }
  }

  const result = job?.result;
  const severityHeadline = useMemo(() => {
    if (!result) return "";
    const urgent = result.findings.filter((finding) => ["critical", "high"].includes(finding.severity)).length;
    return urgent ? `${urgent} 项需要优先处理` : "未发现高优先级风险";
  }, [result]);

  return (
    <section className="workspace" aria-label="仓库体检工作区">
      <form className="scan-form" onSubmit={submit}>
        <div className="input-wrap">
          <span className="github-icon" aria-hidden="true">⌘</span>
          <label htmlFor="repository-url" className="sr-only">公开 GitHub 仓库地址</label>
          <input
            id="repository-url"
            type="url"
            required
            value={repositoryUrl}
            onChange={(event) => setRepositoryUrl(event.target.value)}
            placeholder="https://github.com/owner/repository"
            autoComplete="url"
          />
        </div>
        <button type="submit" disabled={submitting || !repositoryUrl.trim()}>{submitting ? "创建中…" : "开始体检"}<span>→</span></button>
        <label className="ai-toggle"><input type="checkbox" checked={aiAdvice} onChange={(event) => setAiAdvice(event.target.checked)} /><span />附加百炼 AI 建议（确认后调用云端）</label>
      </form>

      {error && <div className="error-banner" role="alert"><b>无法完成请求</b><span>{error}</span></div>}
      {job && !result && !["failed", "cancelled"].includes(job.status) && <ScanProgress status={job.status} progress={job.progress} />}
      {job?.status === "failed" && <div className="error-banner" role="alert"><b>{job.error?.code ?? "SCAN_FAILED"}</b><span>{job.error?.message ?? "扫描未完成。"}</span></div>}

      {result && (
        <div className="results">
          <div className="result-header">
            <div>
              <span className="section-kicker">ASSESSMENT COMPLETE</span>
              <h2>{result.repository.owner} / {result.repository.name}</h2>
              <p>{result.repository.defaultBranch} @ {result.repository.commitSha.slice(0, 8)} · {result.inventory.scannedFiles.toLocaleString()} 个文本文件 · {(result.durationMs / 1000).toFixed(1)} 秒</p>
            </div>
            <div className="result-status"><span />{severityHeadline}</div>
          </div>

          <div className="dashboard-grid">
            <ScoreGauge score={result.score} />
            <DimensionBars dimensions={result.score.dimensions} />
            <RiskSummary findings={result.findings} />
          </div>

          <section className="panel inventory-panel">
            <div className="panel-heading"><div><span className="section-kicker">INVENTORY</span><h2>接入资产</h2></div></div>
            <div className="inventory-grid">
              <div><small>README</small><strong>{result.inventory.readmePath ?? "未发现"}</strong></div>
              <div><small>依赖清单</small><strong>{result.inventory.manifests.length}</strong><span>{result.inventory.manifests.slice(0, 3).join(" · ") || "—"}</span></div>
              <div><small>锁文件</small><strong>{result.inventory.lockfiles.length}</strong><span>{result.inventory.lockfiles.slice(0, 3).join(" · ") || "—"}</span></div>
              <div><small>Windows 脚本</small><strong>{result.inventory.windowsScripts.length}</strong><span>{result.inventory.windowsScripts.slice(0, 3).map((script) => script.path).join(" · ") || "—"}</span></div>
              <div><small>启动命令</small><strong>{result.inventory.startupCommands.length}</strong><span>{result.inventory.startupCommands.slice(0, 3).join(" · ") || "—"}</span></div>
              <div><small>扫描体积</small><strong>{(result.inventory.scannedBytes / 1024).toFixed(0)} KiB</strong><span>跳过 {result.inventory.skippedFiles} 个二进制或超限文件</span></div>
            </div>
          </section>

          <section className="panel advice-panel">
            <div className="panel-heading"><div><span className="section-kicker">ACTION PLAN</span><h2>优先整改建议</h2></div><span className="rule-version">规则 {result.ruleVersion}</span></div>
            <div className="advice-list">
              {result.advice.map((item, index) => <article key={`${item.title}-${index}`}><span>{item.priority}</span><div><h3>{item.title}</h3><p>{item.action}</p><small>{item.reason}</small></div></article>)}
            </div>
            {result.aiAdvice.status === "available" && <div className="ai-advice"><b>AI 补充 · 阿里云百炼 · {result.aiAdvice.model}</b>{result.aiAdvice.usage && <small>本次用量 {result.aiAdvice.usage.totalTokens.toLocaleString()} tokens{result.aiAdvice.usage.estimatedCostCny === null ? "" : ` · 预估 ¥${result.aiAdvice.usage.estimatedCostCny.toFixed(6)}`}</small>}{result.aiAdvice.items.map((item) => <p key={item.title}>{item.priority} · {item.title}：{item.action}</p>)}</div>}
            {result.aiAdvice.status === "unavailable" && <p className="ai-unavailable">AI 建议不可用：{result.aiAdvice.reason}</p>}
          </section>

          <FindingsTable findings={result.findings} />
          <p className="coverage-note">{result.coverage.note}</p>
        </div>
      )}
    </section>
  );
}
