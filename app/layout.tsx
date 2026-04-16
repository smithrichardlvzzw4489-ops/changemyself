import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "美了吗 · 形象改造",
  description: "上传全身照与诉求，AI 形象顾问提问对齐，生成多套发型衣品方案并持续迭代。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
