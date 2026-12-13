import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { JetBrains_Mono } from 'next/font/google';
import './globals.css';

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Micaps system4.0 · 气象信息综合分析处理平台',
  description: '专业级 Web 气象预报与天气图综合分析工作站，支持地面/高空填图、斜压等值线、CMA雷达回波、FY-4B云图、台风路径、交互锋面标绘、T-lnP探空图、垂直剖面及双屏校验。',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" className={`${jetbrainsMono.variable} dark`}>
      <body className="antialiased selection:bg-sky-500/30 selection:text-sky-100">
        {children}
      </body>
    </html>
  );
}
