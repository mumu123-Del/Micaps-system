
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useRef, useState } from 'react';
const stormLogo = '/operations-assets/storm-logo.webp';
const stormDevAvatar = '/operations-assets/storm-dev-avatar.png';
import {
  CAT_META,
  catFromProb,
  fetchSummary,
  formatPct,
  formatRunLabel,
} from '../../data/anvilcast';
import {
  STORM_LAYERS,
  STORM_OUTLOOK,
  STORM_RISKS,
  resolvePlaceName,
  stormDateFor,
  stormFormatText,
  stormSafetyFor,
} from '../../data/stormPlaces';
import { omFetchJson, searchPlaces } from '../../utils/geo';
import type { SharedLocation } from './types';

interface Props {
  run: string;
  selectedLoc: SharedLocation;
  onSelectLoc: (loc: SharedLocation, fly?: boolean) => void;
}

interface Msg {
  id: number;
  user: boolean;
  node: React.ReactNode;
}

const QUICK_PROMPTS = [
  ['今天美国龙卷风风险怎么样？', '🌪️ 今天美国强天气', '读取最新起报龙卷/冰雹/大风峰值'],
  ['东亚未来14天展望怎么样？', '🗓️ 东亚 14 天走势', '逐日综合分级与峰值'],
  ['查询当前太阳天气与地磁暴', '☀️ 实时太阳/地磁暴', '直连 NOAA SWPC Kp 与 R/S/G'],
  ['risk in Tokyo', '📍 东京综合地灾与 AQI', '地震 + 实时天气 + 空气质量 + 海拔'],
  ['查询上海空气质量与天气', '🌫️ 上海 AQI 与降雨', 'Open-Meteo CAMS + 7天降水'],
  ['欧洲第3天大风和暴雨', '💨 欧洲第 3 天展望', '支持任意区域与第 1–14 天'],
  ['什么是条件强度等级 CIG？', '🎚️ 什么是 CIG？', '一般 / 显著 / 极端纹理说明'],
  ['遇到龙卷风怎么办？', '🛡️ 龙卷风避险指南', '实用安全防护口诀'],
];

const FAQS = [
  ['What does a 15% tornado probability mean?（15% 龙卷风概率含义）', '表示在高亮区域内，该预报日任意地点周边 40 公里范围内发生龙卷风的概率约为 15%，与美国 SPC 对流展望定义一致。'],
  ['How far ahead can you forecast?（最长预报时效）', '强天气概率展望最长 14 天，Windy 多模式逐时预报 10 天（ICON 约 7.5 天）。第 1–3 天技巧最高，远期用于识别大尺度形势信号。'],
  ['What is the difference between categorical and individual hazard maps?', '综合分级图（TSTM/MRGL/SLGT/ENH/MDT/HIGH）合并了所有强对流灾害；单项图分别给出龙卷风、冰雹、大风、闪电及 8 项扩展参数的概率。'],
  ['为什么某些区域显示 Live Open-Meteo？', '当 Anvilcast 上游 CDN 暂未缓存某些子区域、试验图层或最新 JSON 摘要时，系统会自动切换至 Open-Meteo 实时 14 天格点数据计算，保证页面所有功能不中断。'],
  ['房产地灾评估的数据来自哪里？', '实时调用 USGS FDSN 30 年地震目录（300 km 半径）、Open-Meteo DEM 高程与坡度、Overpass OSM 最近水体、NOAA SWPC Kp 指数及法国 Géorisques / 德国 DWD 官方接口。'],
];

export const UnifiedAiFooterSection: React.FC<Props> = ({ run, selectedLoc, onSelectLoc }) => {
  const [liveMode, setLiveMode] = useState(true);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [pwaTip, setPwaTip] = useState(false);
  const installRef = useRef<any>(null);
  const msgsRef = useRef<HTMLDivElement | null>(null);

  const [msgs, setMsgs] = useState<Msg[]>([
    {
      id: 1,
      user: false,
      node: (
        <>
          <p><BusinessText text="你好！我是合并后的" /><strong><BusinessText text="风暴观察AI机器人🤖 × GeoAI 实时助手" /></strong>。</p>
          <p><BusinessText text="我可以同时回答：" /><strong><BusinessText text="14 天强天气峰值" /></strong><BusinessText text="（如「东亚第3天暴雨」「全球未来14天」）、" /><strong><BusinessText text="任意城市综合地灾/AQI/地震" /></strong><BusinessText text="（如「risk in Tokyo」「查询北京天气与地震」）、" /><strong><BusinessText text="实时太阳风暴/极光" /></strong><BusinessText text="（如「地磁暴现在几级」）、" /><strong><BusinessText text="CIG 说明与避险办法" /></strong>。</p>
          <p style={{ fontSize: 11.5, color: 'var(--u-faint)' }}><BusinessText text="实验性辅助资料 · 请以官方预警为准 · 真实预警请以官方气象部门为准" /></p>
        </>
      ),
    },
  ]);

  useEffect(() => {
    const onBip = (e: Event) => { e.preventDefault(); installRef.current = e; };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  useEffect(() => {
    if (msgsRef.current) msgsRef.current.scrollTop = msgsRef.current.scrollHeight;
  }, [msgs, typing]);

  const [requestedAt] = useState(Date.now);
  const answer = async (raw: string): Promise<React.ReactNode> => {
    const q = raw.trim();
    const s = q.toLowerCase();

    if (/条件强度|cig|显著|极端|纹理/.test(s)) {
      return (
        <>
          <p><strong><BusinessText text="条件强度等级（CIG）" /></strong><BusinessText text="回答「一旦发生强天气，会有多严重」：" /></p>
          <p>· <strong><BusinessText text="一般 Notable" /></strong><BusinessText text="：稀疏点纹，略高于气候平均；" /><br />· <strong><BusinessText text="显著 Significant" /></strong><BusinessText text="：斜线纹，EF2+ 龙卷 / 2″+ 冰雹 / 65kt+ 大风；" /><br />· <strong><BusinessText text="极端 Extreme" /></strong><BusinessText text="：交叉线纹，爆发级高端环境。" /></p>
        </>
      );
    }
    if (/怎么办|避险|逃生|安全|保护/.test(s)) {
      return (
        <>
          <p><strong><BusinessText text="避险口诀：进屋、去低层、远离窗、护头颈。" /></strong></p>
          <p><BusinessText text="🌪️ 龙卷风：进坚固建筑最低层无窗内间（卫生间/楼梯间），勿躲车内或桥洞。" /><br /><BusinessText text="🧊 冰雹：留室内远离窗户，驾车寻找遮蔽停靠。" /><br /><BusinessText text="💨 大风：固定户外杂物，远离树木、广告牌与电线。" /></p>
        </>
      );
    }
    if (/你好|hello|hi|在吗/.test(s)) {
      return <p><BusinessText text="你好！当前地图选中地点为" /><strong>{selectedLoc.label}</strong><BusinessText text="。直接问我「查当前地点风险」或任何城市/区域/空间天气问题吧。" /></p>;
    }

    // Sample mode
    if (!liveMode) {
      const dm = q.match(/第\s*(\d{1,2})\s*天/) || q.match(/day\s*(\d{1,2})/i);
      const d = dm ? Math.min(14, Math.max(1, parseInt(dm[1], 10))) : 1;
      if (/14|十四|未来|趋势|展望/.test(s) && !dm) {
        return (
          <div className="sc-format-block" style={{ fontSize: 11.5 }}>
            {STORM_OUTLOOK.map((x) => `第${x.day}天 ${x.risk} ${STORM_RISKS[x.risk].cn}（龙卷 ${x.tor}% / 冰雹 ${x.hail}% / 大风 ${x.wind}%）`).join('\n')}
          </div>
        );
      }
      const o = STORM_OUTLOOK[d - 1];
      return (
        <>
          <p><strong>第 {o.day}<BusinessText text="天（" />{stormDateFor(o.day)}）</strong> · {o.region} · <span className={`sc-riskchip ${STORM_RISKS[o.risk].cls}`}>{o.risk}</span></p>
          <div className="sc-format-block" style={{ fontSize: 11.5 }}>{stormFormatText(o)}</div>
          <div className="sc-safe">{stormSafetyFor(o.risk)}</div>
        </>
      );
    }

    // Live: Solar weather
    if (/太阳|地磁|极光|耀斑|solar|kp|aurora|geomag|space|bz|flare/.test(s)) {
      try {
        const [kpR, scR, wR] = await Promise.all([
          fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then((r) => r.json()),
          fetch('https://services.swpc.noaa.gov/products/noaa-scales.json').then((r) => r.json()),
          fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json').then((r) => r.json()),
        ]);
        const kp = kpR[kpR.length - 1]?.estimated_kp ?? kpR[kpR.length - 1]?.kp_index ?? 0;
        const sc = scR?.['0'];
        const wind = wR.find((x: any) => x.active && x.proton_speed) || wR[0];
        return (
          <div className="sc-format-block" style={{ fontSize: 12 }}>
            {`☀️ LIVE NOAA SWPC 空间天气实况\n• 行星 Kp 指数：${Number(kp).toFixed(2)}\n• 官方等级：R${sc?.R?.Scale} (${sc?.R?.Text}) · S${sc?.S?.Scale} (${sc?.S?.Text}) · G${sc?.G?.Scale} (${sc?.G?.Text})\n• 太阳风速：${Math.round(wind?.proton_speed || 0)} km/s · 质子密度 ${wind?.proton_density ?? '—'} p/cm³`}
          </div>
        );
      } catch {
        return <p><BusinessText text="NOAA SWPC 请求暂时失败，请稍后重试。" /></p>;
      }
    }

    // Live: Regional storm outlook
    const regMap: Array<[RegExp, string, string]> = [
      [/东亚/, 'eas', '东亚'],
      [/南美|拉普拉塔/, 'sam', '南美洲'],
      [/澳洲|澳大利亚/, 'aus', '澳大利亚'],
      [/新西兰/, 'nzl', '新西兰'],
      [/欧洲/, 'eur', '欧洲'],
      [/全球|全世界/, 'global', '全球'],
      [/美国/, 'usa', '美国'],
    ];
    const regHit = regMap.find(([re]) => re.test(q));
    if (regHit || (/龙卷|冰雹|14天|十四天|展望|展望图/.test(s) && !/risk|aqi|地震|earthquake|空气/.test(s))) {
      const [, regionId, regionCn] = regHit || [/./, 'usa', '美国'];
      const dm = q.match(/第\s*(\d{1,2})\s*天/) || q.match(/day\s*(\d{1,2})/i);
      const d = dm ? Math.min(14, Math.max(1, parseInt(dm[1], 10))) : (/明天/.test(q) ? 2 : /后天/.test(q) ? 3 : 1);
      const sum = await fetchSummary(run, regionId);
      if (sum) {
        if (/14|十四|未来|趋势|哪天最强/.test(s) && !dm) {
          const lines = Array.from({ length: 14 }, (_, i) => {
            const k = String(i + 1);
            const t = sum.hazards.tornado?.[k]?.p ?? 0;
            const h = sum.hazards.hail?.[k]?.p ?? 0;
            const w = sum.hazards.wind?.[k]?.p ?? 0;
            const c = catFromProb(t, h, w, sum.hazards.lightning?.[k]?.p ?? 0);
            return `第${i + 1}天 ${CAT_META[c].code.padEnd(4)}（龙卷 ${formatPct(t)} / 冰雹 ${formatPct(h)} / 大风 ${formatPct(w)}）`;
          }).join('\n');
          return (
            <>
              <p>📡 <strong><BusinessText text="实时 ·" />{regionCn}<BusinessText text="未来 14 天强天气走势" /></strong>（{sum.source === 'open-meteo' ? 'Live Open-Meteo' : formatRunLabel(run)}）</p>
              <div className="sc-format-block" style={{ fontSize: 11.5 }}>{lines}</div>
            </>
          );
        }
        const k = String(d);
        const t = sum.hazards.tornado?.[k], h = sum.hazards.hail?.[k], w = sum.hazards.wind?.[k], l = sum.hazards.lightning?.[k];
        const extra = STORM_LAYERS.slice(5).find((ly) => q.includes(ly.label));
        const ep = extra ? sum.hazards[extra.id]?.[k] : null;
        return (
          <div className="sc-format-block" style={{ fontSize: 12 }}>
            {`📡 实时 · ${regionCn} · 第 ${d} 天（${sum.source === 'open-meteo' ? 'Live Open-Meteo' : formatRunLabel(run)}）\n🌪️ 龙卷风峰值：${formatPct(t?.p)} — ${resolvePlaceName(t?.lat, t?.lon)}\n🧊 冰雹峰值：${formatPct(h?.p)} — ${resolvePlaceName(h?.lat, h?.lon)}\n💨 大风峰值：${formatPct(w?.p)} — ${resolvePlaceName(w?.lat, w?.lon)}\n⚡ 闪电峰值：${formatPct(l?.p)} — ${resolvePlaceName(l?.lat, l?.lon)}${extra && ep ? `\n📌 ${extra.label}峰值：${formatPct(ep.p)} — ${resolvePlaceName(ep.lat, ep.lon)}` : ''}`}
          </div>
        );
      }
    }

    // Live: GeoAI city / current-location lookup
    let target = selectedLoc;
    if (!/当前地点|这里|此地|here/.test(s)) {
      const cleaned = q
        .replace(/^(请)?(帮我)?(查一下|查询|查|看看|risk|earthquakes?|quake|aqi|air quality|weather|flood|check)\s*/gi, '')
        .replace(/(的)?(综合|实时)?(地灾|风险|地震|空气质量|aqi|天气|降雨|与|和|怎么样|如何|risk|earthquakes?|weather|now|in|near|for|at|of)/gi, ' ')
        .trim();
      if (cleaned.length >= 2) {
        const found = await searchPlaces(cleaned, { limit: 1 });
        if (found.length) {
          target = { lat: found[0].lat, lon: found[0].lon, label: found[0].label };
          onSelectLoc(target, false);
        } else {
          return <p><BusinessText text="未找到地点「" />{cleaned}<BusinessText text="」，请尝试输入完整城市名（例如「查询成都天气与地震」或「risk in Madrid」）。" /></p>;
        }
      }
    }

    try {
      const start = new Date(requestedAt - 365 * 86400000).toISOString().slice(0, 10);
      const [eq, wx, aq, el] = await Promise.all([
        fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${target.lat}&longitude=${target.lon}&maxradiuskm=300&minmagnitude=3.5&starttime=${start}&limit=50&orderby=magnitude`).then((r) => r.json()),
        omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${target.lat}&longitude=${target.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&daily=precipitation_sum&forecast_days=7`),
        omFetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${target.lat}&longitude=${target.lon}&current=us_aqi,pm2_5,pm10,ozone`),
        omFetchJson(`https://api.open-meteo.com/v1/elevation?latitude=${target.lat}&longitude=${target.lon}`),
      ]);
      const eqs = eq?.features || [];
      const top = eqs[0];
      const rain7 = (wx?.daily?.precipitation_sum || []).reduce((a: number, b: number) => a + (b || 0), 0);
      return (
        <>
          <div className="sc-format-block" style={{ fontSize: 12 }}>
            {`📍 ${target.label}（${target.lat.toFixed(3)}, ${target.lon.toFixed(3)}）\n• 海拔：${Math.round(el?.elevation?.[0] ?? 0)} m\n• 实时天气：${wx?.current?.temperature_2m ?? '—'}°C · 湿度 ${wx?.current?.relative_humidity_2m ?? '—'}% · 风速 ${wx?.current?.wind_speed_10m ?? '—'} km/h · 7天降水 ${rain7.toFixed(1)} mm\n• 空气质量：US AQI ${aq?.current?.us_aqi ?? '—'}（PM2.5 ${aq?.current?.pm2_5 ?? '—'} µg/m³，O₃ ${aq?.current?.ozone ?? '—'}）\n• 地震（近1年 300km M≥3.5）：${eqs.length} 次${top ? ` · 最大 M${Number(top.properties.mag).toFixed(1)}（${top.properties.place}）` : ''}`}
          </div>
          <div style={{ marginTop: 6 }}>
            <button type="button" className="u-btn sm primary" onClick={() => { onSelectLoc(target, true); document.getElementById('point')?.scrollIntoView({ behavior: 'smooth' }); }}><BusinessText text="↗ 查看该地完整预报图与报告" /></button>
          </div>
        </>
      );
    } catch {
      return <p><BusinessText text="实时接口查询超时，请稍后重试。" /></p>;
    }
  };

  const ask = (q: string) => {
    const t = q.trim();
    if (!t) return;
    setMsgs((p) => [...p, { id: Date.now(), user: true, node: <p>{t}</p> }]);
    setTyping(true);
    answer(t).then((node) => {
      setTyping(false);
      setMsgs((p) => [...p, { id: Date.now() + 1, user: false, node }]);
    });
  };

  return (
    <>
      <section id="ai" className="u-section alt">
        <div className="u-container">
          <div className="u-sec-head">
            <div>
              <span className="u-sec-kicker"><BusinessText text="06 · UNIFIED AI ASSISTANT (风暴观察AI机器人🤖 × GEOAI)" /></span>
              <h2><BusinessText text="全能气象与地灾 AI 实时助手" /></h2>
              <p className="u-sec-sub"><BusinessText text="合并「风暴观察AI机器人🤖」与「Pandita GeoAI」，直接执行真实 Open-Meteo / USGS / NOAA 接口查询，并同步选中城市至全站。" /></p>
            </div>
            <button type="button" className={`u-btn ${liveMode ? 'ok' : ''}`} onClick={() => setLiveMode(!liveMode)}>
              <BusinessText text={liveMode ? '📡 当前：全能实时模式' : '📋 当前：示例展望模式'} />
            </button>
          </div>

          <div className="sc-chat-grid" style={{ marginTop: 0 }}>
            <div className="sc-quick-list">
              {QUICK_PROMPTS.map(([q, title, sub]) => (
                <button key={q} type="button" className="sc-qchip" onClick={() => ask(q)}>
                  {title}<small>{sub}</small>
                </button>
              ))}
            </div>
            <div className="sc-chatbox">
              <div className="sc-chat-head">
                <div>
                  <b><BusinessText text="风暴观察AI机器人 🤖 × GeoAI" /></b>
                  <small><BusinessText text={liveMode ? '直连实时接口 · 支持中英文城市/区域/空间天气' : '示例展望读法模式'} /></small>
                </div>
                <span className="sc-online" style={{ marginLeft: 'auto' }}><i /><BusinessText text="在线" /></span>
              </div>
              <div className="sc-msgs" ref={msgsRef} aria-live="polite">
                {msgs.map((m) => <div key={m.id} className={`sc-msg ${m.user ? 'user' : ''}`}>{m.node}</div>)}
                {typing && <div className="sc-msg"><div className="sc-typing"><i /><i /><i /></div></div>}
              </div>
              <form className="sc-chat-input" onSubmit={(e) => { e.preventDefault(); ask(input); setInput(''); }}>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="例如：东亚第3天暴雨 / 查询成都天气与地震 / solar weather now / 查当前地点风险"
                />
                <button type="submit"><BusinessText text="发送" /></button>
              </form>
              <></>
            </div>
          </div>
        </div>
      </section>

      {/* Developer (#developer) + FAQ + Disclaimer + Footer */}
      <></>
    </>
  );
};
