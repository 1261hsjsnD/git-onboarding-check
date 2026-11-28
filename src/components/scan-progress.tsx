import type { ScanJobStatus } from "@/types/scan";

const labels: Record<ScanJobStatus, string> = {
  queued: "等待扫描资源",
  fetching: "正在安全获取仓库",
  analyzing: "正在分析文件与风险",
  scoring: "正在计算就绪度",
  complete: "体检完成",
  failed: "扫描失败",
  cancelled: "扫描已取消"
};

export function ScanProgress({ status, progress }: { status: ScanJobStatus; progress: number }) {
  return (
    <div className="progress-card" role="status" aria-live="polite">
      <div className="progress-orbit"><span /></div>
      <div className="progress-content">
        <span className="section-kicker">ANALYZING</span>
        <h2>{labels[status]}</h2>
        <p>只读取公开仓库内容，不会安装依赖或运行任何脚本。</p>
        <div className="progress-track"><span style={{ width: `${Math.max(4, progress)}%` }} /></div>
        <small>{progress}%</small>
      </div>
    </div>
  );
}
