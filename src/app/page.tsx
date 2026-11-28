import { RepositoryInspector } from "@/components/repository-inspector";

export default function HomePage() {
  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="RepoReady 首页">
          <span className="brand-mark">R</span>
          <span>RepoReady</span>
        </a>
        <span className="topbar-note">公开仓库 · 默认分支 · 静态分析</span>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">GIT ONBOARDING CHECK</p>
          <h1>接手一个仓库前，<br />先看清它的真实状态。</h1>
          <p className="hero-lead">
            一次检查文档、依赖、启动入口、平台绑定和敏感信息风险，输出可解释的接入就绪度。
          </p>
          <div className="trust-row" aria-label="安全保证">
            <span>不执行仓库代码</span>
            <span>密钥默认脱敏</span>
            <span>评分规则可解释</span>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="signal-card signal-card-one"><b>README</b><span>完整度</span><strong>25</strong></div>
          <div className="signal-card signal-card-two"><b>SECURITY</b><span>风险卫生</span><strong>20</strong></div>
          <div className="signal-ring"><span>100</span><small>READY</small></div>
          <div className="grid-plane" />
        </div>
      </section>

      <RepositoryInspector />

      <footer>
        <span>RepoReady MVP</span>
        <span>扫描范围：GitHub 默认分支当前快照，不含 Git 历史与子模块。</span>
      </footer>
    </main>
  );
}
