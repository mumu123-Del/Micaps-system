
import { BusinessText } from '@/modules/operations/BusinessText';
import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 no-print">
      <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <div className="font-display text-base font-bold tracking-tight"><BusinessText text="StormPulse" /><span className="text-sky-400"><BusinessText text="风暴智算" /></span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)] max-w-xl">
              统一整合 Anvilcast 全球 14 天强对流概率展望、Pandita Data 7 信号地灾情报与 30+ 实时模拟，以及「风暴观察AI机器人🤖」中文风暴中心问答与 7 大区域 13 图层展望。
            </p>
            <p className="text-[11px] leading-relaxed text-amber-500/90"><BusinessText text="⚠️ 免责声明：本系统为独立实验性平台，" /><strong><BusinessText text="不能用于生命安全决策" /></strong><BusinessText text="，不能替代任何国家或地区官方气象、地震及防灾机构发布的预警与警报。" /></p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-[var(--text-primary)]"><BusinessText text="核心模块" /></div>
            <ul className="space-y-1.5 text-[var(--text-muted)]">
              <li><Link href="/operations/forecast" className="hover:text-sky-400"><BusinessText text="全球 14 天强天气展望" /></Link></li>
              <li><Link href="/operations/spot" className="hover:text-sky-400"><BusinessText text="任意点位 Spot 预报" /></Link></li>
              <li><Link href="/operations/geohazard" className="hover:text-sky-400"><BusinessText text="Brain 7 信号地灾报告" /></Link></li>
              <li><Link href="/operations/china" className="hover:text-sky-400"><BusinessText text="中国 34 省灾害监测" /></Link></li>
              <li><Link href="/operations/simulations" className="hover:text-sky-400"><BusinessText text="空间天气 · 磁力计 · 30+ 模拟" /></Link></li>
            </ul>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-[var(--text-primary)]"><BusinessText text="AI 与开发者" /></div>
            <ul className="space-y-1.5 text-[var(--text-muted)]">
              <li><Link href="/operations/storm-center" className="hover:text-sky-400"><BusinessText text="风暴中心中文版" /></Link></li>
              <li><Link href="/storm-center#developer" className="hover:text-sky-400"><BusinessText text="开发者 · 风暴观察AI机器人🤖" /></Link></li>
              <li><Link href="/storm-center#chat" className="hover:text-sky-400"><BusinessText text="AI 机器人实时问答" /></Link></li>
              <li><Link href="/operations/developers" className="hover:text-sky-400"><BusinessText text="REST API 文档与密钥" /></Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5 text-[11px] font-mono text-[var(--text-muted)]">
          <span>Data: USGS · NASA EONET/FIRMS · NOAA SWPC · Open-Meteo (GloFAS/CAMS) · ECMWF ERA5 (CC BY 4.0) · WeatherNext</span>
          <span><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></span>
        </div>
      </div>
    </footer>
  );
}
