import { ProductImage } from '@/components/ProductImage';
import React from 'react';
const stormLogo = '/operations-assets/storm-logo.webp';
const stormDevAvatar = '/operations-assets/storm-dev-avatar.png';
import { ANVILCAST_ORIGIN, FALLBACK_RUN, imgUrl } from '../data/anvilcast';

export type SiteTab = 'hub' | 'anvilcast' | 'pandita' | 'storm' | 'all';

interface Props {
  onSelect: (tab: SiteTab, opts?: { developer?: boolean }) => void;
}

export const HubOverview: React.FC<Props> = ({ onSelect }) => {
  return (
    <div
      style={{
        minHeight: 'calc(100vh - var(--switcher-h, 44px))',
        background:
          'radial-gradient(ellipse 800px 420px at 15% 10%, rgba(111,213,154,0.12), transparent 65%), radial-gradient(ellipse 700px 400px at 85% 20%, rgba(0,230,230,0.12), transparent 65%), radial-gradient(ellipse 700px 400px at 50% 90%, rgba(94,214,155,0.08), transparent 70%), #090c10',
        color: '#eef1f4',
        fontFamily: "'Space Grotesk', 'Noto Sans SC', system-ui, sans-serif",
        padding: '54px 20px 72px',
      }}
    >
      <div style={{ maxWidth: 1220, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', maxWidth: 780, margin: '0 auto 44px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 14px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.04)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11.5,
              color: '#9fb0c0',
              marginBottom: 18,
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: 999, background: '#6fd59a' }} />
            3-IN-1 FULL REPLICA · 实时数据驱动 · 独立视觉系统
          </div>
          <h1 style={{ fontSize: 'clamp(30px, 4.4vw, 52px)', fontWeight: 700, lineHeight: 1.12, margin: 0, letterSpacing: '-0.025em' }}>
            三大气象与地灾情报站<br />
            <span style={{ background: 'linear-gradient(90deg, #6fd59a, #00e6e6, #e5c65c)', WebkitBackgroundClip: 'text', color: 'transparent' }}>
              全量内容完整复刻
            </span>
          </h1>
          <p style={{ fontSize: 16, color: '#9aa7b4', margin: '18px auto 0', lineHeight: 1.65 }}>
            完整复刻 <strong style={{ color: '#fff' }}>Anvilcast</strong>、<strong style={{ color: '#fff' }}>Pandita Data</strong> 与 <strong style={{ color: '#fff' }}>风暴中心（风暴观察AI机器人🤖 #developer）</strong> 全部页面、版块、交互功能与实时外部数据接口。点击任意卡片进入独立站点，或一键全部展开浏览。
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 24 }}>
            <button
              onClick={() => onSelect('all')}
              style={{
                background: 'linear-gradient(90deg, #6fd59a, #00e6e6)',
                color: '#081014',
                border: 'none',
                borderRadius: 10,
                padding: '11px 20px',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              ⟱ 一页展开全部三个站点
            </button>
            <button
              onClick={() => onSelect('storm', { developer: true })}
              style={{
                background: 'rgba(255,255,255,0.06)',
                color: '#eef1f4',
                border: '1px solid rgba(255,255,255,0.18)',
                borderRadius: 10,
                padding: '11px 18px',
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              🤖 直达风暴中心 #developer
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
          {/* Card 1: Anvilcast */}
          <div
            style={{
              background: '#1b1a17',
              border: '1px solid #3b3934',
              borderRadius: 16,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ position: 'relative', height: 190, overflow: 'hidden', background: '#24231f', borderBottom: '1px solid #3b3934' }}>
              <ProductImage
                src={imgUrl(FALLBACK_RUN, 'categorical', 'usa', 4, 'dark')}
                alt="Anvilcast preview"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <span style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(27,26,23,0.88)', border: '1px solid #4d4b44', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: '#6fd59a' }}>
                01 · anvilcast.com
              </span>
            </div>
            <div style={{ padding: 22, flex: 1, display: 'flex', flexDirection: 'column' }}>
              <ProductImage src={`${ANVILCAST_ORIGIN}/logo_horizontal.png`} alt="Anvilcast" style={{ height: 22, width: 'auto', alignSelf: 'flex-start', filter: 'invert(1)', marginBottom: 12 }} />
              <p style={{ fontSize: 13.5, color: '#a0a0a0', margin: '0 0 14px', lineHeight: 1.6 }}>
                14-day global tornado, hail, wind &amp; lightning probability forecasts in SPC outlook style. Warm dark/light theme toggle.
              </p>
              <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 18px', fontSize: 12.5, color: '#d0d0cb', display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                <li>✓ Home（Hero / ~3% Problem / Pipeline / Product / CIG / Disclaimer）</li>
                <li>✓ Forecasts 三栏工作台（26 区域 · 实时起报 · Day/2×2/All/History）</li>
                <li>✓ Spot 单点预报（城市搜索 / 定位 / 14 天条带 / 4 类 SVG 时序图）</li>
                <li>✓ About 完整说明与 6 项 FAQ 折叠问答</li>
              </ul>
              <button
                onClick={() => onSelect('anvilcast')}
                style={{ background: '#6fd59a', color: '#121512', border: 'none', borderRadius: 9, padding: '10px 16px', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
              >
                进入 Anvilcast →
              </button>
            </div>
          </div>

          {/* Card 2: Pandita Data */}
          <div
            style={{
              background: '#030811',
              border: '1px solid rgba(0,230,230,0.38)',
              borderRadius: 16,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 0 32px rgba(0,230,230,0.08)',
            }}
          >
            <div
              style={{
                position: 'relative',
                height: 190,
                background: 'radial-gradient(circle at 30% 35%, rgba(0,230,230,0.22), transparent 60%), radial-gradient(circle at 75% 65%, rgba(255,0,102,0.2), transparent 60%), #020508',
                borderBottom: '1px solid rgba(0,230,230,0.25)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(2,5,8,0.88)', border: '1px solid rgba(0,230,230,0.4)', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontFamily: "'Share Tech Mono', monospace", color: '#00e6e6' }}>
                02 · panditadata.com
              </span>
              <div style={{ fontFamily: "'Orbitron', sans-serif", fontSize: 34, fontWeight: 900, letterSpacing: '0.08em', lineHeight: 1, textAlign: 'center' }}>
                PANDITA<br />
                <span style={{ background: 'linear-gradient(90deg, #00e6e6, #ff0066, #ffaa00)', WebkitBackgroundClip: 'text', color: 'transparent' }}>DATA</span>
              </div>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#00ff9d', marginTop: 10 }}>● USGS · NASA · NOAA · 7-SIGNAL BRAIN</div>
            </div>
            <div style={{ padding: 22, flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontFamily: "'Orbitron', sans-serif", fontWeight: 700, fontSize: 16, color: '#00e6e6', marginBottom: 8 }}>Geohazard Intelligence</div>
              <p style={{ fontSize: 13.5, color: '#9fb0c0', margin: '0 0 14px', lineHeight: 1.6 }}>
                Cyberpunk 3D space-parallax platform for underwriting &amp; policyholders, with live USGS/NASA/NOAA feeds.
              </p>
              <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 18px', fontSize: 12.5, color: '#c8d6e5', display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                <li>✓ 完整 14 项导航 + 欧洲灾害横幅 + 3D 视差星空 Hero</li>
                <li>✓ 实时 Property Risk Engine（地址搜索 / 30年地震 / 海拔坡度 / 损失估算）</li>
                <li>✓ Brain Dashboard（实时 USGS 震中图 + 7 信号合成 + 官方嵌入切换）</li>
                <li>✓ 西班牙地块报告、中国 34 省监测、3 大数据包、10 大行业、242 国报告、GeoAI</li>
              </ul>
              <button
                onClick={() => onSelect('pandita')}
                style={{ background: 'linear-gradient(135deg, #00e6e6, #00b4d8)', color: '#020508', border: 'none', borderRadius: 9, padding: '10px 16px', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
              >
                进入 Pandita Data →
              </button>
            </div>
          </div>

          {/* Card 3: Storm Center */}
          <div
            style={{
              background: '#12161a',
              border: '1px solid #303a34',
              borderRadius: 16,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                position: 'relative',
                height: 190,
                background: 'radial-gradient(ellipse at 70% 25%, rgba(94,214,155,0.22), transparent 65%), #171c20',
                borderBottom: '1px solid #303a34',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                padding: 16,
              }}
            >
              <span style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(18,22,26,0.9)', border: '1px solid #303a34', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: '#5ed69b' }}>
                03 · storm-center-latest.html#developer
              </span>
              <ProductImage src={stormLogo} alt="风暴中心" style={{ height: 48, borderRadius: 8 }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(29,35,41,0.9)', border: '1px solid #303a34', borderRadius: 999, padding: '5px 12px 5px 6px' }}>
                <ProductImage src={stormDevAvatar} alt="开发者" style={{ width: 28, height: 28, borderRadius: '50%', background: '#fff' }} />
                <span style={{ fontSize: 12.5, fontWeight: 700 }}>风暴观察AI机器人🤖 · 开发者</span>
              </div>
            </div>
            <div style={{ padding: 22, flex: 1, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontWeight: 900, fontSize: 17, color: '#5ed69b', marginBottom: 8 }}>风暴中心 · 中文严重天气展望</div>
              <p style={{ fontSize: 13.5, color: '#a9b3ab', margin: '0 0 14px', lineHeight: 1.6 }}>
                完整复刻原版中文页面、开发者主页卡片（抖音/小红书）、AI 机器人问答、天气特效与 7 大区域实时高清图集。
              </p>
              <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 18px', fontSize: 12.5, color: '#eef1e9', display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                <li>✓ #developer 开发者卡片（原版头像 / 火山号 / 小红书号 / IP：日本）</li>
                <li>✓ 风暴观察AI机器人🤖 中文问答（7 个快捷提问 + 任意第 1–14 天）</li>
                <li>✓ 7 大区域（美/东亚/南美/澳/新/全球/欧）× 13 图层 × 14 天实时展望图</li>
                <li>✓ 中文地名峰值解析、高清缩放查看器、雨电特效、CIG 与安全避险</li>
              </ul>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  onClick={() => onSelect('storm')}
                  style={{ background: '#5ed69b', color: '#0e1a13', border: 'none', borderRadius: 9, padding: '10px 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                >
                  进入风暴中心 →
                </button>
                <button
                  onClick={() => onSelect('storm', { developer: true })}
                  style={{ background: '#232a30', color: '#eef1e9', border: '1px solid #303a34', borderRadius: 9, padding: '10px 12px', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                >
                  跳至 #developer
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
