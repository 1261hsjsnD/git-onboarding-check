import type { ScoreDimension } from "@/types/scan";

export function DimensionBars({ dimensions }: { dimensions: ScoreDimension[] }) {
  return (
    <section className="panel dimension-panel">
      <div className="panel-heading"><div><span className="section-kicker">SCORE PROFILE</span><h2>五维评分</h2></div></div>
      <div className="dimension-list">
        {dimensions.map((dimension) => {
          const percent = Math.round((dimension.score / dimension.maxScore) * 100);
          return (
            <div className="dimension-item" key={dimension.key}>
              <div className="dimension-meta">
                <span>{dimension.label}</span><strong>{dimension.score}<small> / {dimension.maxScore}</small></strong>
              </div>
              <div className="bar-track"><span style={{ width: `${percent}%` }} /></div>
              {dimension.deductions.length > 0 && <p>{dimension.deductions.join(" · ")}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
