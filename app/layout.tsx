import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "小红书爆款标题生成器 - AI免费生成",
  description: "输入主题，AI帮你生成10个小红书爆款标题，免费使用",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
