import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RepoReady · Git 接入体检",
  description: "输入公开 GitHub 仓库，检查文档、依赖、脚本、路径与敏感信息风险。"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
