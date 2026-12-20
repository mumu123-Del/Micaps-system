
import { ProductImage } from '@/components/ProductImage';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useRef, useState } from 'react';

const stormLogo = '/operations-assets/storm-logo.webp';
const stormDevAvatar = '/operations-assets/storm-dev-avatar.png';
import { ANVILCAST_ORIGIN, FALLBACK_RUN, fetchLatest } from '../../data/anvilcast';
import {
  STORM_OUTLOOK,
  STORM_REGIONS,
  STORM_RISKS,
  stormDateFor,
  stormFormatText,
  stormSafetyFor,
  type StormOutlookDay,
} from '../../data/stormPlaces';
import { StormRegionSection } from './StormRegionSection';
import { StormMapViewer } from './StormMapViewer';

interface Props {
  scrollToDeveloper?: number;
  embedded?: boolean;
}

interface ChatMsg {
  id: number;
  user: boolean;
  node: React.ReactNode;
}

function renderBotOutlook(o: StormOutlookDay, haz: 'cat' | 'tor' | 'hail' | 'wind'): React.ReactNode {
  const r = STORM_RISKS[o.risk];
  const focus =
    haz === 'tor' ? `龙卷风概率为 ${o.tor}%` :
    haz === 'hail' ? `冰雹概率为 ${o.hail}%` :
    haz === 'wind' ? `破坏性大风概率为 ${o.wind}%` :
    `龙卷风 ${o.tor}% · 冰雹 ${o.hail}% · 大风 ${o.wind}%`;
  return (
    <>
      <p>
        <strong>第 {o.day}<BusinessText text="天（" />{stormDateFor(o.day)}）</strong><BusinessText text="重点区域在" /><strong>{o.region}</strong><BusinessText text="，综合分级为" />{' '}
        <span className={`sc-riskchip ${r.cls}`}>{r.code} {r.cn}</span>，{focus}<BusinessText text="，条件强度 CIG：" /><strong>{o.cig}</strong>。
      </p>
      <p>{o.summary}</p>
      <div className="sc-format-block">{stormFormatText(o)}</div>
      <div className="sc-safe">{stormSafetyFor(o.risk)}</div>
    </>
  );
}

function buildBotAnswer(q: string): React.ReactNode {
  const s = q.toLowerCase();
  const dayMatch = q.match(/第\s*(\d{1,2})\s*天/) || q.match(/day\s*(\d{1,2})/i);
  const day = dayMatch ? Math.min(14, Math.max(1, parseInt(dayMatch[1], 10))) : 1;
  const o = STORM_OUTLOOK[day - 1];

  if (/你好|hello|hi|在吗/.test(s)) {
    return (
      <>
        <p><BusinessText text="你好！我是" /><strong><BusinessText text="风暴观察AI机器人🤖" /></strong><BusinessText text="，头顶的砧状云就是我的天线。你可以问我：龙卷风、冰雹、大风、未来 14 天展望（比如「第 5 天怎么样」）、条件强度，或者避险办法。" /></p>
        <div className="sc-safe"><BusinessText text="先给你一个总览：第 1 天为" />{STORM_RISKS[STORM_OUTLOOK[0].risk].cn}<BusinessText text="，第 5 天最强（加强风险 ENH）。生命安全以官方预警为准。" /></div>
      </>
    );
  }
  if (/14|十四|未来|一周|趋势|展望/.test(s)) {
    return (
      <>
        <p><BusinessText text="这是" /><strong><BusinessText text="未来 14 天" /></strong><BusinessText text="的逐日走势（示例展望）：" /></p>
        <div className="sc-format-block">
          {STORM_OUTLOOK.map((x) => {
            const r = STORM_RISKS[x.risk];
            return `第${x.day}天 ${r.code} ${r.cn}（龙卷 ${x.tor}% / 冰雹 ${x.hail}% / 大风 ${x.wind}%）`;
          }).join('\n')}
        </div>
        <p><BusinessText text="要点：第 5 天最强，为" /><strong><BusinessText text="加强风险（ENH）" /></strong><BusinessText text="，冰雹与大风概率达 30%；第 7、12、14 天也有显著的条件强度信号。时效越远，不确定性越大。" /></p>
        <div className="sc-safe">{stormSafetyFor('ENH')}</div>
        <p style={{ fontSize: 12, color: 'var(--faint)' }}><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></p>
      </>
    );
  }
  if (/条件强度|cig|显著|极端|纹理|斜线/.test(s)) {
    return (
      <>
        <p><strong><BusinessText text="条件强度等级（CIG）" /></strong><BusinessText text="回答的是另一个问题：强天气" /><em><BusinessText text="一旦发生" /></em><BusinessText text="，会有多猛。" /></p>
        <p>
          · <strong><BusinessText text="一般（Notable）" /></strong><BusinessText text="：稀疏点纹，强度只比气候平均略高；" /><br />
          · <strong><BusinessText text="显著（Significant）" /></strong><BusinessText text="：斜线纹，可能出现 EF2+ 龙卷风、2 英寸+ 冰雹、65 节+ 大风；" /><br />
          · <strong><BusinessText text="极端（Extreme）" /></strong><BusinessText text="：交叉线纹，高端爆发级环境。" /></p>
        <p><BusinessText text="比如第 5 天概率 30% 且 CIG 为「显著」，意思是：发生的可能性不低，而且一旦发生就偏强。页面下方「强度说明」一节有图示。" /></p>
      </>
    );
  }
  if (/怎么办|避险|安全|躲|逃生|保护/.test(s)) {
    return (
      <>
        <p><strong><BusinessText text="避险口诀：进屋、去低层、远离窗、护头颈。" /></strong></p>
        <p><BusinessText text="🌪️ 龙卷风：进坚固建筑最低层的内间（卫生间/楼梯间），用厚毯或头盔护头，不要躲车里或桥洞下。" /><br /><BusinessText text="🧊 冰雹：留在室内远离窗户，开车找坚固遮蔽停靠。" /><br /><BusinessText text="💨 大风：提前固定户外杂物，远离树木、广告牌和电线。" /></p>
        <div className="sc-safe"><BusinessText text="⚠️ 真实强天气发生时，请第一时间听从当地气象部门的官方预警和指引——本机器人是实验性系统，不能替代官方预警。" /></div>
      </>
    );
  }
  if (/龙卷|tornado/.test(s)) return renderBotOutlook(o, 'tor');
  if (/冰雹|hail/.test(s)) return renderBotOutlook(o, 'hail');
  if (/大风|强风|阵风|wind/.test(s)) return renderBotOutlook(o, 'wind');
  if (/风险|等级|天气|预报|怎么样|如何/.test(s)) return renderBotOutlook(o, 'cat');
  return (
    <>
      <p><BusinessText text="这个问题我还在学习中，不过关于" /><strong><BusinessText text="强对流天气" /></strong><BusinessText text="我很在行。你可以试试问我：" /></p>
      <p><BusinessText text="· 「今天龙卷风风险怎么样？」" /><br /><BusinessText text="· 「第 5 天冰雹概率是多少？」" /><br /><BusinessText text="· 「未来 14 天展望怎么样？」" /><br /><BusinessText text="· 「遇到龙卷风怎么办？」" /></p>
      {renderBotOutlook(STORM_OUTLOOK[0], 'cat')}
    </>
  );
}

const QUICK_QS = [
  ['今天龙卷风风险怎么样？', '🌪️ 今天龙卷风风险怎么样？', '查看第 1 天龙卷风概率与风险等级'],
  ['冰雹概率是多少？', '🧊 冰雹概率是多少？', '含大冰雹（2 英寸+）信号说明'],
  ['大风会很强吗？', '💨 大风会很强吗？', '破坏性大风概率与阵风提醒'],
  ['未来14天展望怎么样？', '🗓️ 未来 14 天展望怎么样？', '逐日风险走势一览'],
  ['第5天是什么风险等级？', '📅 第 5 天是什么风险等级？', '任意问第 1–14 天都可以'],
  ['什么是条件强度等级？', '🎚️ 什么是条件强度等级？', '一般 / 显著 / 极端（CIG）说明'],
  ['遇到龙卷风怎么办？', '🛡️ 遇到龙卷风怎么办？', '实用的避险安全提醒'],
];

export const StormCenterSite: React.FC<Props> = ({ scrollToDeveloper = 0, embedded = false }) => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [run, setRun] = useState(FALLBACK_RUN);
  const [fxOn, setFxOn] = useState(true);
  const [flash, setFlash] = useState(false);

  // 14-day sample outlook state
  const [selDay, setSelDay] = useState(1);
  const [selHaz, setSelHaz] = useState<'cat' | 'tor' | 'hail' | 'wind'>('cat');

  // Chat state
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    {
      id: 1,
      user: false,
      node: (
        <>
          <p><BusinessText text="你好，我是" /><strong><BusinessText text="风暴观察AI机器人🤖" /></strong><BusinessText text="！我按风暴中心的格式解读强天气展望。" /></p>
          <p><BusinessText text="今天（第 1 天）重点区域在" /><strong><BusinessText text="美国东南部至大西洋中部沿岸" /></strong><BusinessText text="，为" /><span className="sc-riskchip r-SLGT"><BusinessText text="SLGT 轻微风险" /></span><BusinessText text="：龙卷风 5% · 冰雹 15% · 大风 15%。" /></p>
          <p><BusinessText text="点左侧（手机上在上方）的问题，或直接打字问我吧——也可以问「第几天」看任意一天。" /></p>
          <p style={{ fontSize: 12, color: 'var(--faint)' }}><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></p>
        </>
      ),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [typing, setTyping] = useState(false);
  const msgsRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewer, setViewer] = useState<{ src: string | null; title: string; meta: string }>({ src: null, title: '', meta: '' });
  const [pwaTip, setPwaTip] = useState(false);

  useEffect(() => {
    fetchLatest().then((d) => setRun(d.currentRun));
  }, []);

  useEffect(() => {
    if (scrollToDeveloper) {
      setTimeout(() => {
        rootRef.current?.querySelector('#developer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, [scrollToDeveloper]);

  useEffect(() => {
    if (msgsRef.current) msgsRef.current.scrollTop = msgsRef.current.scrollHeight;
  }, [msgs, typing]);

  // Subtle ambient rain/lightning weather FX canvas
  useEffect(() => {
    if (!fxOn) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const drops = Array.from({ length: 65 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      len: 10 + Math.random() * 18,
      spd: 4 + Math.random() * 5,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = theme === 'dark' ? 'rgba(94, 214, 155, 0.16)' : 'rgba(23, 114, 69, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of drops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.25, d.y + d.len);
        d.x -= d.spd * 0.25;
        d.y += d.spd;
        if (d.y > canvas.height) { d.y = -20; d.x = Math.random() * (canvas.width + 100); }
      }
      ctx.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const flashTimer = window.setInterval(() => {
      if (Math.random() < 0.35) {
        setFlash(true);
        setTimeout(() => setFlash(false), 120);
      }
    }, 5500);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.clearInterval(flashTimer);
    };
  }, [fxOn, theme]);

  const ask = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setMsgs((prev) => [...prev, { id: Date.now(), user: true, node: <p>{trimmed}</p> }]);
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMsgs((prev) => [...prev, { id: Date.now() + 1, user: false, node: buildBotAnswer(trimmed) }]);
    }, 550);
  };

  const scrollTo = (id: string) => {
    rootRef.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cur = STORM_OUTLOOK[selDay - 1];
  const curRisk = STORM_RISKS[cur.risk];

  return (
    <div className="sc-root" data-theme={theme} ref={rootRef}>
      {/* SVG Icon Sprite */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <symbol id="i-cat" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 11.2 12 4l8 7.2" /><path d="M6.6 9.4V20h10.8V9.4" /><path d="M10 20v-6h4v6" /></g></symbol>
          <symbol id="i-tor" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 5h16" /><path d="M6.6 9.6h10.8" /><path d="M9.2 14.2h5.6" /><path d="M11 18.8h2" /></g></symbol>
          <symbol id="i-wind" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h9.2a2.9 2.9 0 1 0-2.9-2.9" /><path d="M3 12.5h14.5a3 3 0 1 1-3 3" /><path d="M3 17h6.5a2.3 2.3 0 1 1-2.3 2.3" /></g></symbol>
          <symbol id="i-hail" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="9" cy="7.8" r="3.1" /><circle cx="16.6" cy="10.2" r="2.5" /><circle cx="11.2" cy="15.8" r="2.8" /></g></symbol>
          <symbol id="i-light" viewBox="0 0 24 24"><path fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" d="M13.2 2.2 5.4 13.6h5.4l-1.9 8.2 8-11.7h-5.5z" /></symbol>
          <symbol id="i-flood" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 9c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2" /><path d="M2 15.5c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2" /></g></symbol>
          <symbol id="i-rain" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6.8 14.5a4.4 4.4 0 1 1 .8-8.7A5.6 5.6 0 0 1 18.6 7a3.8 3.8 0 0 1-1 7.5z" /><path d="M8 17.5l-1 3M12.5 17.5l-1 3M17 17.5l-1 3" /></g></symbol>
          <symbol id="i-snow" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" /></g></symbol>
          <symbol id="i-fog" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 8h13M7 12.5h13M4 17h11" /></g></symbol>
          <symbol id="i-cloud" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M7 18.5a4.75 4.75 0 1 1 .9-9.4A6 6 0 0 1 19.6 11a3.9 3.9 0 0 1-1.1 7.5z" /></symbol>
          <symbol id="i-eye" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></g></symbol>
        </defs>
      </svg>

      {fxOn && !embedded && <canvas ref={canvasRef} className="sc-fx-canvas" aria-hidden="true" />}
      {!embedded && <div className="sc-fx-flash" style={{ opacity: flash ? 1 : 0 }} aria-hidden="true" />}

      {/* Header */}
      <header className="sc-header">
        <div className="sc-wrap sc-nav">
          <></>
          <nav className="sc-navlinks">
            <button onClick={() => scrollTo('sc-top')}><BusinessText text="首页" /></button>
            <button className="on" onClick={() => scrollTo('developer')}><BusinessText text="开发者" /></button>
            <button onClick={() => scrollTo('chat')}><BusinessText text="机器人问答" /></button>
            <button onClick={() => scrollTo('forecast')}><BusinessText text="14 天展望" /></button>
            <button onClick={() => scrollTo('usmaps')}><BusinessText text="美国" /></button>
            <button onClick={() => scrollTo('eamaps')}><BusinessText text="东亚" /></button>
            <button onClick={() => scrollTo('samaps')}><BusinessText text="南美" /></button>
            <button onClick={() => scrollTo('aumaps')}><BusinessText text="澳洲" /></button>
            <button onClick={() => scrollTo('nzmaps')}><BusinessText text="新西兰" /></button>
            <button onClick={() => scrollTo('glmaps')}><BusinessText text="全球" /></button>
            <button onClick={() => scrollTo('eumaps')}><BusinessText text="欧洲" /></button>
            <button onClick={() => scrollTo('cig')}><BusinessText text="强度说明" /></button>
            <button onClick={() => scrollTo('disclaimer')}><BusinessText text="来源与声明" /></button>
            <span className="sc-source-badge mono"><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></span>
          </nav>
          <button
            className="sc-theme-toggle"
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? '切换到白天模式' : '切换到黑夜模式'}
            title={theme === 'dark' ? '切换到白天模式' : '切换到黑夜模式'}
          >
            <BusinessText text={theme === 'dark' ? '☾' : '☀'} />
          </button>
        </div>
      </header>

      <main id="sc-top" style={{ position: 'relative', zIndex: 1 }}>
        {/* HERO */}
        <div className="sc-hero">
          <div className="sc-wrap sc-hero-grid">
            <div>
              <p className="sc-kicker-mono"><BusinessText text="— 风暴中心 / 严重天气概率预报" /></p>
              <h1><BusinessText text="龙卷风、冰雹和" /><br /><BusinessText text="大风概率。" /><br />
                <span className="grad"><BusinessText text="提前 14 天。" /></span> <span className="graypart"><BusinessText text="全球覆盖。" /></span>
              </h1>
              <p className="sc-lead"><BusinessText text="采用风暴中心风格的概率展望，覆盖全球陆地，展望期长达第 14 天——其中数值摘要含合成演示，未在本系统验证校准或技巧。现在，你还可以直接问页面里的" /><strong><BusinessText text="风暴观察AI机器人🤖" /></strong>。
              </p>
              <div>
                <span className="sc-copyline"><span className="dot" /><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></span>
              </div>
              <div className="sc-hero-actions">
                <button className="sc-btn primary" onClick={() => scrollTo('chat')}><BusinessText text="问机器人 🤖 →" /></button>
                <button className="sc-btn" onClick={() => scrollTo('forecast')}><BusinessText text="查看 14 天展望" /></button>
              </div>
              <div className="sc-stats">
                <div><b>14 <span>天</span></b><small><BusinessText text="最长预报时效" /></small></div>
                <div><b><BusinessText text="全球" /></b><small><BusinessText text="覆盖范围 · 分灾害细节" /></small></div>
                <div><b>4 <span>类</span></b><small><BusinessText text="龙卷风 / 冰雹 / 大风 / 综合" /></small></div>
              </div>
            </div>

            <div className="sc-robot-card" aria-label="风暴观察AI机器人">
              <div className="sc-robot-name"><BusinessText text="🤖 风暴观察AI机器人" /><span className="sc-online"><i /><BusinessText text="在线" /></span>
              </div>
              <div className="sc-bubble"><BusinessText text="你好，我是风暴观察AI机器人！我可以按风暴中心的格式告诉你" /><strong><BusinessText text="龙卷风、冰雹、大风的概率、风险等级和条件强度" /></strong><BusinessText text="，还能讲未来 14 天展望和避险办法。往下滑，或者点左边按钮直接问我吧。" /></div>
              <div className="sc-stamp"><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></div>
            </div>
          </div>
        </div>

        {/* 开发者 #developer */}
        <></>

        {/* 机器人问答 */}
        <section className="sc-section" id="chat">
          <div className="sc-wrap">
            <p className="sc-kicker"><BusinessText text="和机器人聊聊。" /></p>
            <h2><BusinessText text="风暴观察AI机器人🤖 问答" /></h2>
            <p className="sc-lead"><BusinessText text="点一个现成问题，或者在输入框里自己打字。机器人会用中文回答，给出风暴中心格式的概率展望、风险等级（边缘 / 轻微 / 加强 / 中等 / 高风险）和安全提醒。" /></p>
            <p style={{ marginTop: 10 }}><span className="sc-copyline"><span className="dot" /><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></span></p>

            <div className="sc-chat-grid">
              <div>
                <p className="sc-ctl-label" style={{ marginTop: 0 }}><BusinessText text="你可以这样问" /></p>
                <div className="sc-quick-list">
                  {QUICK_QS.map(([q, title, sub]) => (
                    <button key={q} className="sc-qchip" onClick={() => ask(q)}>
                      {title}
                      <small>{sub}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="sc-chatbox">
                <div className="sc-chat-head">
                  <div>
                    <b><BusinessText text="风暴观察AI机器人 🤖" /></b>
                    <small><BusinessText text="风暴中心格式概率展望 · 中文回答 · 示例展望模式" /></small>
                  </div>
                  <span className="sc-online" style={{ marginLeft: 'auto' }}><i /><BusinessText text="在线" /></span>
                </div>
                <div className="sc-msgs" ref={msgsRef} aria-live="polite">
                  {msgs.map((m) => (
                    <div key={m.id} className={`sc-msg ${m.user ? 'user' : ''}`}>{m.node}</div>
                  ))}
                  {typing && (
                    <div className="sc-msg"><div className="sc-typing"><i /><i /><i /></div></div>
                  )}
                </div>
                <form
                  className="sc-chat-input"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    ask(chatInput);
                    setChatInput('');
                  }}
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="输入问题，例如：第3天冰雹概率是多少？"
                    aria-label="向风暴观察AI机器人提问"
                  />
                  <button type="submit"><BusinessText text="发送" /></button>
                </form>
                <></>
              </div>
            </div>
          </div>
        </section>

        {/* 14 天展望 */}
        <section className="sc-section" id="forecast">
          <div className="sc-wrap">
            <p className="sc-kicker"><BusinessText text="你会看到什么。" /></p>
            <h2><BusinessText text="14 天展望 · 四种灾害自由切换" /></h2>
            <p className="sc-lead"><BusinessText text="每次运行发布一份综合分级展望和各单项灾害图，版式沿用气象工作者熟悉的风暴中心格式。叠加的纹理表示" /><strong><BusinessText text="条件强度等级（CIG）" /></strong><BusinessText text="——强天气一旦发生，哪里更可能更猛烈。" /></p>

            <p className="sc-ctl-label"><BusinessText text="灾害类型" /></p>
            <div className="sc-tabs">
              {([
                ['cat', '综合', 'i-cat'],
                ['tor', '龙卷风', 'i-tor'],
                ['hail', '冰雹', 'i-hail'],
                ['wind', '大风', 'i-wind'],
              ] as const).map(([id, label, ic]) => (
                <button key={id} className={`sc-tab ${selHaz === id ? 'on' : ''}`} onClick={() => setSelHaz(id)}>
                  <svg className="sc-hz-ic" aria-hidden="true"><use href={`#${ic}`} /></svg>
                  {label}
                </button>
              ))}
            </div>

            <p className="sc-ctl-label"><BusinessText text="预报日（第 1 天 = 今天）" /></p>
            <div className="sc-days">
              {STORM_OUTLOOK.map((o) => {
                const r = STORM_RISKS[o.risk];
                return (
                  <button key={o.day} className={`sc-day-pill ${selDay === o.day ? 'on' : ''}`} onClick={() => setSelDay(o.day)}>
                    <span>第{o.day}天</span>
                    <span className={`sc-riskchip ${r.cls}`} style={{ fontSize: 10, padding: '1px 5px' }}>{r.code}</span>
                  </button>
                );
              })}
            </div>

            <div className="sc-outlook">
              <div>
                <p className="sc-kicker-mono">
                  {selHaz === 'cat' ? '综合' : selHaz === 'tor' ? '龙卷风' : selHaz === 'hail' ? '冰雹' : '大风'}<BusinessText text="展望 ·" />{cur.region}
                </p>
                <h3>第 {cur.day}<BusinessText text="天展望（" />{stormDateFor(cur.day)}）</h3>
                <p style={{ margin: '10px 0 4px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}><BusinessText text="综合风险：" /></span>
                  <span className={`sc-riskchip ${curRisk.cls}`}>{curRisk.code} {curRisk.cn}</span>
                </p>
                <p style={{ color: 'var(--muted)', margin: '10px 0 0' }}>{cur.summary}</p>
                <div className="sc-safe">{stormSafetyFor(cur.risk)}</div>
                <div className="sc-stamp"><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></div>
              </div>
              <div>
                {[
                  { id: 'tor', label: '龙卷风概率', ic: 'i-tor', v: cur.tor, color: '#e05252' },
                  { id: 'hail', label: '冰雹概率', ic: 'i-hail', v: cur.hail, color: '#e9c84a' },
                  { id: 'wind', label: '大风概率', ic: 'i-wind', v: cur.wind, color: '#ef8f3c' },
                ].map((row) => (
                  <div key={row.id} className={`sc-probrow ${selHaz !== 'cat' && selHaz !== row.id ? 'dim' : ''}`}>
                    <div className="lab">
                      <span><svg className="sc-hz-ic" style={{ color: row.color }} aria-hidden="true"><use href={`#${row.ic}`} /></svg>{row.label}</span>
                      <b className="mono">{row.v}%</b>
                    </div>
                    <div className="bar"><i style={{ width: `${Math.min(100, (row.v / 60) * 100)}%`, background: row.color }} /></div>
                  </div>
                ))}
                <p className="sc-ctl-label"><BusinessText text="风暴中心格式文本" /></p>
                <div className="sc-format-block">{stormFormatText(cur)}</div>
                <p style={{ fontSize: 13.5, color: 'var(--muted)', margin: '8px 0 0' }}><BusinessText text="条件强度（CIG）：" /><b>{cur.cig}</b></p>
              </div>
            </div>

            <div className="sc-legend">
              <div><span className="sw r-TSTM" /><BusinessText text="一般雷暴 TSTM" /></div>
              <div><span className="sw r-MRGL" /><BusinessText text="边缘风险 MRGL" /></div>
              <div><span className="sw r-SLGT" /><BusinessText text="轻微风险 SLGT" /></div>
              <div><span className="sw r-ENH" /><BusinessText text="加强风险 ENH" /></div>
              <div><span className="sw r-MDT" /><BusinessText text="中等风险 MDT" /></div>
              <div><span className="sw r-HIGH" /><BusinessText text="高风险 HIGH" /></div>
            </div>

            <p className="sc-ctl-label"><BusinessText text="概率等级图例" /></p>
            <div className="sc-prob-legend" aria-label="概率等级图例">
              {[
                ['#b26bff', '60%', '极高'],
                ['#ff5da2', '45%', '很高'],
                ['#ff5252', '30%', '高'],
                ['#ffd83d', '15%', '中'],
                ['#ffe27a', '10%', '中低'],
                ['#f2c09a', '5%', '低'],
                ['#4ade80', '2%', '很低'],
              ].map(([c, p, l]) => (
                <span key={p} className="sc-pl-chip"><span className="sc-pl-sq" style={{ background: c }} /><b>{p}</b><small>{l}</small></span>
              ))}
            </div>
            <p style={{ fontSize: 13, color: 'var(--faint)', marginTop: 10 }}><BusinessText text="概率数字表示对应灾害在指定范围内发生的可能性，数值越高风险越高；概率条按灾害类型着色（龙卷风红、冰雹黄、大风橙），长度与数值对应。" /></p>
            <p style={{ marginTop: 16 }}>
              <button className="sc-btn" type="button" onClick={() => setFxOn(!fxOn)} aria-pressed={fxOn}><BusinessText text="🌩️ 天气特效：" /><BusinessText text={fxOn ? '开' : '关'} />
              </button>
            </p>

            <p className="sc-ctl-label"><BusinessText text="全球重点区域（点卡片跳到对应预报日）" /></p>
            <div className="sc-region-grid">
              {[
                [10, '美国', '龙卷风、冰雹、大风综合展望 · 带 CIG 纹理'],
                [5, '南美洲', '拉普拉塔盆地——世界级强对流区'],
                [7, '欧洲', '中欧与意大利北部强对流信号'],
                [7, '东亚', '日本列岛沿岸风险区'],
                [13, '东南亚', '群岛地区广覆盖的雷暴风险'],
                [8, '印度', '东部沿海一带风险信号'],
              ].map(([d, name, desc]) => (
                <button key={String(name)} className="sc-region-btn" onClick={() => setSelDay(Number(d))}>
                  <span className="d">第 {d} 天</span>
                  <b>{name}</b>
                  <span>{desc}</span>
                </button>
              ))}
            </div>
            <p style={{ fontSize: 13, color: 'var(--faint)', marginTop: 14 }}><BusinessText text="说明：以上为示例展望数据，用于演示风暴中心展望的读法与等级体系，并非实时官方预报数值。" /></p>
          </div>
        </section>

        {/* ALL 7 REGIONAL LIVE MAP SECTIONS */}
        {STORM_REGIONS.map((cfg) => (
          <StormRegionSection
            key={cfg.sectionId}
            cfg={cfg}
            run={run}
            theme={theme}
            onOpenViewer={(src, title, meta) => setViewer({ src, title, meta })}
          />
        ))}

        {/* 问题与原理 */}
        <section className="sc-section">
          <div className="sc-wrap">
            <p className="sc-kicker"><BusinessText text="问题所在。" /></p>
            <h2><BusinessText text="最好的强天气指导，只覆盖了一小部分地球。" /></h2>
            <div className="sc-cig-grid" style={{ marginTop: 22 }}>
              <div>
                <p className="sc-lead" style={{ marginTop: 0 }}><BusinessText text="以往的每日强天气展望为龙卷风、冰雹和破坏性大风发布概率展望——但只覆盖美国本土，约占全球 3% 的陆地面积。其他地方，人们只能看原始模式输出靠猜。" /></p>
                <p className="sc-big3">~3%</p>
                <p style={{ color: 'var(--muted)', maxWidth: 340, margin: 0 }}><BusinessText text="在风暴中心之前，全球陆地中能每天获得公开、分灾害概率预报的比例。" /></p>
              </div>
              <div>
                <p className="sc-kicker"><BusinessText text="它是怎么工作的。" /></p>
                <h3 style={{ fontSize: 24, margin: '0 0 10px' }}><BusinessText text="从集合预报，到分灾害展望" /></h3>
                <p style={{ color: 'var(--muted)', margin: 0 }}><BusinessText text="风暴中心接入领先 AI 天气模型的集合预报，提取驱动强对流的大气要素——不稳定能量、风切变、水汽、抬升触发——再用按灾害类型和强度阈值分别训练的机器学习模型，生成概率展望。" /></p>
              </div>
            </div>
            <figure className="sc-worldmap">
              <ProductImage
                src={`${ANVILCAST_ORIGIN}/world_problem_${theme}.png`}
                alt="全球覆盖对比图：绿色为风暴中心每日展望覆盖区（美国本土），风暴中心覆盖全球每一块陆地"
                loading="lazy"
              />
              <figcaption>
                <span style={{ display: 'inline-block', width: 13, height: 13, borderRadius: 3, background: '#43b48d', verticalAlign: '-2px', marginRight: 6 }} /><BusinessText text="风暴中心每日展望覆盖区（美国本土）" /><span style={{ display: 'inline-block', width: 13, height: 13, borderRadius: 3, background: theme === 'dark' ? '#4d4b44' : '#bab6a6', verticalAlign: '-2px', marginRight: 6 }} /><BusinessText text="风暴中心 —— 全球每一块陆地" /></figcaption>
            </figure>
            <div className="sc-steps">
              <div className="sc-step"><p className="n"><BusinessText text="步骤 01" /></p><h3><BusinessText text="接入集合预报" /></h3><p><BusinessText text="AI 天气模型的集合预报，每天刷新。" /></p></div>
              <div className="sc-step"><p className="n"><BusinessText text="步骤 02" /></p><h3><BusinessText text="提取强对流要素" /></h3><p><BusinessText text="提取驱动强对流的配料：不稳定、切变、水汽、抬升。" /></p></div>
              <div className="sc-step"><p className="n"><BusinessText text="步骤 03" /></p><h3><BusinessText text="分灾害建模" /></h3><p><BusinessText text="机器学习模型按每种灾害、每个强度阈值分别训练。" /></p></div>
              <div className="sc-step"><p className="n"><BusinessText text="步骤 04" /></p><h3><BusinessText text="校准与发布" /></h3><p><BusinessText text="概率用 20 多年风暴报告校准，再以风暴中心展望格式发布。" /></p></div>
            </div>
          </div>
        </section>

        {/* 条件强度 CIG */}
        <section className="sc-section" id="cig">
          <div className="sc-wrap">
            <p className="sc-kicker"><BusinessText text="条件强度。" /></p>
            <div className="sc-cig-grid">
              <div>
                <h2><BusinessText text="不只是会不会发生——" /><br /><BusinessText text="还有会有多严重。" /></h2>
                <p className="sc-lead"><BusinessText text="条件强度等级（CIG）是第二个概率，前提是强天气确实发生。纹理图案告诉读者：一旦发生，强度大概到什么级别——这是“零星几个龙卷风”和“强而长的龙卷风”之间的区别。" /></p>
              </div>
              <div>
                <div className="sc-cig-row"><div className="sc-hatch h-notable" /><div><h3><BusinessText text="一般 · Notable" /></h3><p><BusinessText text="稀疏点纹。强度只比气候平均略高一点。" /></p></div></div>
                <div className="sc-cig-row"><div className="sc-hatch h-significant" /><div><h3><BusinessText text="显著 · Significant" /></h3><p><BusinessText text="斜线纹。出现 EF2 级以上龙卷风、2 英寸以上冰雹、65 节以上大风的信号。" /></p></div></div>
                <div className="sc-cig-row" style={{ borderBottom: 'none' }}><div className="sc-hatch h-extreme" /><div><h3><BusinessText text="极端 · Extreme" /></h3><p><BusinessText text="交叉线纹。高端配置——强对流爆发级别的环境。" /></p></div></div>
              </div>
            </div>

            <p className="sc-kicker" style={{ marginTop: 44 }}><BusinessText text="安全提醒。" /></p>
            <h2 style={{ fontSize: 30 }}><BusinessText text="强天气来了，这样保护自己" /></h2>
            <div className="sc-safe-grid">
              <div className="sc-safe-card"><div className="ic">🌪️</div><h3><BusinessText text="龙卷风" /></h3><p><BusinessText text="立刻进入坚固建筑的最低层、远离窗户的内间（卫生间、楼梯间）；用厚毯或头盔护住头颈。不要躲在车里或桥洞下。" /></p></div>
              <div className="sc-safe-card"><div className="ic">🧊</div><h3><BusinessText text="冰雹" /></h3><p><BusinessText text="留在室内、远离窗户和天窗；开车时找坚固遮蔽处停靠，不要停在桥下堵住交通；切勿站在树下。" /></p></div>
              <div className="sc-safe-card"><div className="ic">💨</div><h3><BusinessText text="破坏性大风" /></h3><p><BusinessText text="提前固定院内杂物；强风来临时远离窗户、广告牌、树木和电线；不要在空旷地带和水上停留。" /></p></div>
            </div>
          </div>
        </section>

        {/* 声明 */}
        <section className="sc-section" id="disclaimer">
          <div className="sc-wrap">
            <p className="sc-kicker"><BusinessText text="重要。" /></p>
            <div className="sc-disclaimer">
              <div>
                <p className="tag"><BusinessText text="免责声明 DISCLAIMER" /></p>
                <h3 style={{ fontSize: 24, margin: '0 0 10px' }}><BusinessText text="不能用于生命安全决策。" /></h3>
                <p><BusinessText text="风暴中心与本页的风暴观察AI机器人都是独立的" /><strong><BusinessText text="实验性系统" /></strong><BusinessText text="，不能替代任何官方气象服务。" /></p>
                <p style={{ marginTop: 12 }}><span className="sc-copyline" style={{ marginTop: 0 }}><span className="dot" /><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></span></p>
              </div>
              <div>
                <p><b><BusinessText text="警报和预警请以官方来源为准。" /></b><BusinessText text="本页与任何国家气象部门或官方预报机构无隶属关系，也未获其背书，不能替代官方发布。" /></p>
                <p><b><BusinessText text="美国以外地区的预报属于实验性质。" /></b><BusinessText text="模型主要用美国强天气报告训练，推广到全球存在明显的外推不确定性。" /></p>
                <p><b><BusinessText text="生命安全以官方预警为准。" /></b><BusinessText text="遇到强天气，请第一时间查看当地气象部门的预警，并按官方指引避险。" /></p>
                <p><b><BusinessText text="数据条款。" /></b><BusinessText text="包含经修改的哥白尼气候变化服务信息（ECMWF ERA5，CC BY 4.0）；WeatherNext 数据 © 2024–2026 Google LLC，按其条款使用。" /></p>
                <p>
                  <span className="sc-pill"><BusinessText text="ECMWF ERA5" /></span>
                  <span className="sc-pill"><BusinessText text="ERA5 再分析" /></span>
                  <span className="sc-pill"><BusinessText text="历史风暴报告" /></span>
                </p>
                <div className="sc-stamp" style={{ fontSize: 13 }}><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 页脚 */}
      <></>

      <StormMapViewer
        src={viewer.src}
        title={viewer.title}
        meta={viewer.meta}
        onClose={() => setViewer({ src: null, title: '', meta: '' })}
      />
    </div>
  );
};
