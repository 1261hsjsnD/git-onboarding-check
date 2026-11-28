"use client";

import { useMemo, useState } from "react";
import type { Finding, FindingCategory, Severity } from "@/types/scan";

const categoryLabels: Record<FindingCategory, string> = {
  documentation: "文档",
  dependencies: "依赖",
  startup: "启动",
  windows: "Windows",
  paths: "路径",
  secrets: "敏感信息"
};

export function FindingsTable({ findings }: { findings: Finding[] }) {
  const [severity, setSeverity] = useState<Severity | "all">("all");
  const [category, setCategory] = useState<FindingCategory | "all">("all");
  const filtered = useMemo(
    () => findings.filter((finding) => (severity === "all" || finding.severity === severity) && (category === "all" || finding.category === category)),
    [findings, severity, category]
  );

  return (
    <section className="panel findings-panel">
      <div className="panel-heading findings-heading">
        <div><span className="section-kicker">FINDINGS</span><h2>主要风险清单</h2></div>
        <div className="filters">
          <label>严重度<select value={severity} onChange={(event) => setSeverity(event.target.value as Severity | "all")}>
            <option value="all">全部</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="info">Info</option>
          </select></label>
          <label>类别<select value={category} onChange={(event) => setCategory(event.target.value as FindingCategory | "all")}>
            <option value="all">全部</option>{Object.entries(categoryLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select></label>
        </div>
      </div>
      <div className="finding-list">
        {filtered.length === 0 && <div className="empty-state">当前筛选条件下没有风险项。</div>}
        {filtered.map((finding) => (
          <article className="finding-row" key={finding.id}>
            <div className={`severity-mark severity-${finding.severity}`}><span>{finding.severity}</span></div>
            <div className="finding-body">
              <div className="finding-title"><h3>{finding.title}</h3><span>{categoryLabels[finding.category]}</span><span>{finding.confidence} confidence</span></div>
              <p>{finding.description}</p>
              {(finding.path || finding.line) && <code>{finding.path}{finding.line ? `:${finding.line}` : ""}</code>}
              {finding.snippet && <pre>{finding.snippet}</pre>}
              <div className="finding-fix"><b>建议</b><span>{finding.recommendation}</span></div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
