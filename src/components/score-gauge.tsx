import type { ScoreSummary } from "@/types/scan";

export function ScoreGauge({ score }: { score: ScoreSummary }) {
  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  const dash = (score.total / 100) * circumference;
  return (
    <div className="score-card">
      <div className="score-gauge" aria-label={`接入就绪度 ${score.total} 分，等级 ${score.grade}`}>
        <svg viewBox="0 0 190 190" role="img">
          <circle className="gauge-track" cx="95" cy="95" r={radius} />
          <circle
            className={`gauge-value grade-${score.grade.toLowerCase()}`}
            cx="95"
            cy="95"
            r={radius}
            strokeDasharray={`${dash} ${circumference - dash}`}
          />
        </svg>
        <div className="gauge-label">
          <span>{score.total}</span>
          <small>/ 100</small>
        </div>
      </div>
      <div className="score-caption">
        <span className={`grade-pill grade-${score.grade.toLowerCase()}`}>{score.grade}</span>
        <div><strong>{score.label}</strong><small>接入就绪度</small></div>
      </div>
      {score.caps.map((cap) => <p className="score-cap" key={cap}>{cap}</p>)}
    </div>
  );
}
