import type { Finding, Severity } from "@/types/scan";

const severities: Array<{ key: Severity; label: string }> = [
  { key: "critical", label: "Critical" },
  { key: "high", label: "High" },
  { key: "medium", label: "Medium" },
  { key: "low", label: "Low" },
  { key: "info", label: "Info" }
];

export function RiskSummary({ findings }: { findings: Finding[] }) {
  return (
    <section className="panel risk-overview">
      <div className="panel-heading"><div><span className="section-kicker">RISK SIGNALS</span><h2>风险分布</h2></div><strong>{findings.length}</strong></div>
      <div className="risk-counts">
        {severities.map(({ key, label }) => (
          <div className={`risk-count severity-${key}`} key={key}>
            <span>{findings.filter((finding) => finding.severity === key).length}</span>
            <small>{label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
