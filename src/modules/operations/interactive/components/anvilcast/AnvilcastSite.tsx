import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useRef, useState } from 'react';

import {
  ANVILCAST_ORIGIN,
  FALLBACK_RUN,
  analyzeOutlookDays,
  fetchLatest,
  formatRunLabel,
  imgUrl,
} from '../../data/anvilcast';
import { AnvilcastForecast } from './AnvilcastForecast';
import { AnvilcastSpot } from './AnvilcastSpot';
import { geocodeSearch } from '../../data/geo';

type AcPage = 'home' | 'forecast' | 'spot' | 'about';

const SocialIcons: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <>
    <a href="https://x.com/anvilcast" target="_blank" rel="noopener noreferrer" aria-label="X" className="ac-nav-social">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
    </a>
    <a href="https://bsky.app/profile/anvilcast.com" target="_blank" rel="noopener noreferrer" aria-label="Bluesky" className="ac-nav-social">
      <svg viewBox="0 0 568 501" width={size} height={size} fill="currentColor"><path d="M123.121 33.664C188.241 82.553 258.281 181.68 284 234.873c25.719-53.192 95.759-152.32 160.879-201.21C491.866-1.611 568-28.906 568 57.947c0 17.346-9.945 145.713-15.778 166.555-20.275 72.453-94.155 90.933-159.875 79.748C507.222 323.8 536.444 388.56 473.333 453.32c-119.86 122.992-172.272-30.859-185.702-70.281-2.462-7.227-3.614-10.608-3.631-7.733-.017-2.875-1.169.506-3.631 7.733-13.43 39.422-65.842 193.273-185.702 70.281-63.111-64.76-33.89-129.52 80.986-149.071-65.72 11.185-139.6-7.295-159.875-79.748C9.945 203.659 0 75.291 0 57.946 0-28.906 76.135-1.612 123.121 33.664Z" /></svg>
    </a>
    <a href="https://instagram.com/anvilcast" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="ac-nav-social">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
    </a>
    <a href="https://threads.net/@anvilcast" target="_blank" rel="noopener noreferrer" aria-label="Threads" className="ac-nav-social">
      <svg viewBox="0 0 192 192" width={size} height={size} fill="currentColor"><path d="M141.537 88.988a66.667 66.667 0 0 0-2.518-1.143c-1.482-27.307-16.403-42.94-41.457-43.1h-.398c-15.09 0-27.376 6.416-35.099 18.234l13.666 9.354c5.729-8.698 14.614-10.562 21.433-10.562h.265c8.248.053 14.474 2.452 18.503 7.13 2.932 3.405 4.893 8.111 5.864 14.05-7.314-1.243-15.224-1.626-23.68-1.14-23.82 1.371-39.134 15.264-38.105 34.568.522 9.792 5.4 18.216 13.735 23.719 7.047 4.652 16.124 6.927 25.557 6.412 12.458-.683 22.231-5.436 29.049-14.127 5.178-6.6 8.453-15.153 9.899-25.93 5.937 3.583 10.337 8.298 12.767 13.966 4.132 9.635 4.373 25.468-8.546 38.376-11.319 11.308-24.925 16.2-45.488 16.351-22.809-.169-40.06-7.484-51.275-21.742C35.236 139.966 29.808 120.682 29.605 96c.203-24.682 5.63-43.966 16.133-57.317C56.954 24.425 74.204 17.11 97.013 16.94c22.975.17 40.526 7.52 52.171 21.847 5.71 7.026 10.015 15.86 12.853 26.162l16.147-4.308c-3.44-12.68-8.853-23.606-16.219-32.668C147.036 9.607 125.202.195 97.07 0h-.113C68.882.195 47.292 9.643 32.788 28.08 19.882 44.485 13.224 67.315 13.001 95.932L13 96l.001.068c.223 28.617 6.881 51.447 19.787 67.852C47.292 182.357 68.882 191.806 96.957 192h.113c24.96-.173 42.554-6.708 57.048-21.19 18.963-18.944 18.392-42.691 12.142-57.27-4.484-10.454-13.033-18.945-24.723-24.552Z" /></svg>
    </a>
  </>
);

export const AnvilcastSite: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('anvilcast-theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch { return 'dark'; }
  });
  const [page, setPage] = useState<AcPage>('home');
  const [runs, setRuns] = useState<string[]>([FALLBACK_RUN]);
  const [run, setRun] = useState<string>(FALLBACK_RUN);
  const [newRunCount, setNewRunCount] = useState(0);
  const [regionCode, setRegionCode] = useState('us');
  const [hazard, setHazard] = useState('categorical');
  const [day, setDay] = useState(1);
  const [spotLoc, setSpotLoc] = useState({ lat: 35.47, lon: -97.52, label: 'Oklahoma City, USA' });

  useEffect(() => {
    try { localStorage.setItem('anvilcast-theme', theme); } catch {}
  }, [theme]);

  // Parse deep-link hash #anvilcast/forecast/{code}/{hazard}/d{day}
  useEffect(() => afterCommit(() => {
    const m = window.location.hash.match(/^#anvilcast\/forecast\/([a-z]{2})\/([a-z_]+)\/d(\d{1,2})$/i);
    if (m) {
      setRegionCode(m[1].toLowerCase());
      setHazard(m[2].toLowerCase());
      setDay(Math.min(14, Math.max(1, parseInt(m[3], 10))));
      setPage('forecast');
    }
  }), []);

  // Home featured worst days
  const [featuredDays, setFeaturedDays] = useState<Record<string, number>>({
    usa: 4, eur: 3, sam: 5, eas: 2, sea: 3, ind: 4,
  });

  // Hero spot search
  const [heroQuery, setHeroQuery] = useState('');
  const [heroSug, setHeroSug] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const searchTimer = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const load = (force = false) => {
      fetchLatest(force).then((d) => {
        if (!active) return;
        setRuns(d.runs);
        setRun(d.currentRun);
        Promise.all(
          ['usa', 'eur', 'sam', 'eas', 'sea', 'ind'].map(async (rid) => {
            const res = await analyzeOutlookDays(d.currentRun, rid, 'dark');
            const order = ['high', 'mdt', 'enh', 'slgt', 'mrgl', 'tstm'];
            let worst = res[0];
            for (const a of res) {
              if (!worst) { worst = a; continue; }
              if (order.indexOf(a.level) < order.indexOf(worst.level)) worst = a;
            }
            return [rid, worst?.day ?? 0] as const;
          })
        ).then((pairs) => {
          if (!active) return;
          const map = Object.fromEntries(pairs);
          // fall back to the USA outlook for regions with no published image
          const fallback = map.usa || 1;
          for (const k of Object.keys(map)) if (!map[k]) map[k] = fallback;
          setFeaturedDays(map as Record<string, number>);
        });
      });
    };
    load(false);
    // 5-minute auto-refresh polling matching anvilcast.js
    const poll = window.setInterval(async () => {
      const fresh = await fetchLatest(true);
      if (!active) return;
      setRuns((prev) => {
        const added = fresh.runs.filter((r) => !prev.includes(r)).length;
        if (added > 0) setNewRunCount(added);
        return prev;
      });
    }, 300000);
    return () => { active = false; window.clearInterval(poll); };
  }, []);

  const openForecast = (code: string, haz = 'categorical', d?: number) => {
    setRegionCode(code);
    setHazard(haz);
    if (d) setDay(d);
    setPage('forecast');
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openSpot = (lat: number, lon: number, label: string) => {
    setSpotLoc({ lat, lon, label });
    setPage('spot');
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleHeroSearch = (v: string) => {
    setHeroQuery(v);
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (v.trim().length < 3) { setHeroSug([]); return; }
    searchTimer.current = window.setTimeout(async () => {
      setHeroSug(await geocodeSearch(v.trim(), 5));
    }, 400);
  };

  const scrollToSection = (id: string) => {
    setPage('home');
    setTimeout(() => {
      rootRef.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const latest = runs[0] || FALLBACK_RUN;

  return (
    <div className="ac-root" data-theme={theme} ref={rootRef}>
      {/* Topbar */}
      <header className="ac-topbar">
        <div className="ac-topbar-row">
          <></>

          <nav className="ac-nav-links" aria-label="Primary">
            <button className={`ac-nav-link ${page === 'home' ? 'active' : ''}`} onClick={() => setPage('home')}>Home</button>
            <button className={`ac-nav-link ${page === 'forecast' ? 'active' : ''}`} onClick={() => setPage('forecast')}>Forecasts</button>
            <button className={`ac-nav-link ${page === 'spot' ? 'active' : ''}`} onClick={() => setPage('spot')}>Spot</button>
            <button className={`ac-nav-link ${page === 'about' ? 'active' : ''}`} onClick={() => setPage('about')}>About</button>
          </nav>

          <div className="ac-nav-socials">
            <SocialIcons />
          </div>

          <button
            className="ac-theme-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? '☾' : '☀'}
          </button>
        </div>
      </header>

      {newRunCount > 0 && (
        <div style={{ background: 'var(--accent)', color: '#111', padding: '8px 18px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, fontSize: 13, fontWeight: 600 }}>
          <span>{newRunCount} new forecast run{newRunCount > 1 ? 's' : ''} available.</span>
          <button
            style={{ background: '#111', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 }}
            onClick={async () => {
              const d = await fetchLatest(true);
              setRuns(d.runs);
              setRun(d.currentRun);
              setNewRunCount(0);
            }}
          >Load</button>
          <button style={{ background: 'none', border: 'none', fontSize: 16, cursor: 'pointer' }} onClick={() => setNewRunCount(0)}>×</button>
        </div>
      )}

      {/* HOME */}
      {page === 'home' && (
        <main>
          {/* HERO */}
          <section className="ac-hero">
            <div className="ac-container ac-hero-inner">
              <div>
                <span className="ac-eyebrow">Anvilcast &nbsp;/&nbsp; Severe Weather Probability Forecasts</span>
                <h1>
                  Tornado, hail, and wind probability.
                  <span className="line2"><span className="accent">14 days out.</span> <span className="muted">Everywhere.</span></span>
                </h1>
                <p className="ac-hero-lead">
                  SPC-style probability outlooks for the whole planet, out to Day 14 —
                  calibrated against 20+ years of ground-truth severe weather reports and
                  updated daily.
                </p>
                <div className="ac-hero-actions">
                  <button className="ac-btn-primary" onClick={() => openForecast('us', 'categorical', featuredDays.usa)}>
                    Explore forecasts →
                  </button>
                  <button className="ac-btn-secondary" onClick={() => setPage('spot')}>
                    Spot forecast
                  </button>
                </div>
                <div className="ac-spot-wrap">
                  <div className="ac-spot-bar">
                    <button
                      className="ac-icon-btn"
                      title="Use my location"
                      onClick={() => {
                        navigator.geolocation?.getCurrentPosition((pos) =>
                          openSpot(pos.coords.latitude, pos.coords.longitude, 'My Location')
                        );
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <circle cx="8" cy="8" r="3" /><line x1="8" y1="1" x2="8" y2="4" /><line x1="8" y1="12" x2="8" y2="15" /><line x1="1" y1="8" x2="4" y2="8" /><line x1="12" y1="8" x2="15" y2="8" />
                      </svg>
                    </button>
                    <input
                      type="text"
                      value={heroQuery}
                      onChange={(e) => handleHeroSearch(e.target.value)}
                      placeholder="Spot forecast for any location"
                      aria-label="Search city or enter coordinates"
                    />
                  </div>
                  {heroSug.length > 0 && (
                    <ul className="ac-suggestions">
                      {heroSug.map((s, i) => (
                        <li key={i}>
                          <button onClick={() => openSpot(parseFloat(s.lat), parseFloat(s.lon), s.display_name.split(',').slice(0, 2).join(', '))}>
                            {s.display_name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="ac-hero-meta">
                  <div className="ac-hero-stat">
                    <div className="num">14<span className="num-unit"> days</span></div>
                    <div className="lbl">Maximum lead time</div>
                  </div>
                  <div className="ac-hero-stat">
                    <div className="num">Global</div>
                    <div className="lbl">Coverage, hazard-level detail</div>
                  </div>
                  <div className="ac-hero-stat">
                    <div className="num">4<span className="num-unit">×</span></div>
                    <div className="lbl">Daily update cadence</div>
                  </div>
                </div>
              </div>

              <div className="ac-hero-stack">
                <div className="ac-hero-map" onClick={() => openForecast('us', 'categorical', featuredDays.usa)}>
                  <ProductImage src={imgUrl(latest, 'categorical', 'usa', featuredDays.usa, theme)} alt="Latest USA categorical outlook" />
                  <div className="ac-hero-tag mono">
                    <span style={{ color: 'var(--accent)' }}>●</span>
                    <span>CATEGORICAL · USA · DAY {featuredDays.usa}</span>
                  </div>
                </div>
                <div className="ac-hero-map" onClick={() => openForecast('eu', 'categorical', featuredDays.eur)}>
                  <ProductImage src={imgUrl(latest, 'categorical', 'eur', featuredDays.eur, theme)} alt="Latest Europe categorical outlook" />
                  <div className="ac-hero-tag mono">
                    <span style={{ color: 'var(--accent-2)' }}>●</span>
                    <span>CATEGORICAL · EUROPE · DAY {featuredDays.eur}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* PROBLEM */}
          <section className="ac-section" id="ac-home-problem">
            <div className="ac-container">
              <span className="ac-section-label">the problem.</span>
              <h2>The best severe-weather guidance on Earth covers only part of it.</h2>
              <div className="ac-problem-grid">
                <div>
                  <p className="ac-lead" style={{ marginTop: 0 }}>
                    The Storm Prediction Center issues world-class probabilistic outlooks for tornado, hail, and damaging wind — for roughly 3% of the planet&apos;s land surface. Everywhere else, you are reading raw model output and guessing.
                  </p>
                  <div className="ac-big-stat">~<span className="pct">3%</span></div>
                  <p className="ac-big-stat-sub">Share of global land with daily, publicly available, hazard-level severe-weather probability forecasts before Anvilcast.</p>
                </div>
                <div>
                  <div className="ac-problem-map">
                    <ProductImage
                      src={`${ANVILCAST_ORIGIN}/world_problem_${theme}.png`}
                      alt="SPC covers the contiguous United States; Anvilcast covers every land region."
                    />
                  </div>
                  <div className="ac-problem-legend">
                    <div><span className="ac-swatch" style={{ background: '#6fd59a' }} />SPC daily outlooks</div>
                    <div><span className="ac-swatch" style={{ background: theme === 'dark' ? '#4d4b44' : '#bab6a6' }} />Anvilcast — every land region</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* HOW IT WORKS */}
          <section className="ac-section" id="ac-home-pipeline">
            <div className="ac-container">
              <span className="ac-section-label">how it works.</span>
              <h2>From ensemble forecast<br />to hazard-level outlook.</h2>
              <p className="ac-lead">
                Anvilcast takes ensemble forecasts from leading AI weather models, processes the atmospheric fields associated with severe convection — instability, shear, moisture, forcing — and runs them through machine learning models trained separately for each hazard type and intensity threshold.
              </p>
              <div className="ac-pipeline">
                <div className="ac-pipe-step">
                  <div>
                    <h4>Ingest ensemble</h4>
                    <p>An ensemble of AI weather forecasts, refreshed every day.</p>
                  </div>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16" /></svg>
                </div>
                <div className="ac-pipe-step">
                  <div>
                    <h4>Severe-weather features</h4>
                    <p>Extract the ingredients that drive severe convection — instability, shear, moisture, forcing.</p>
                  </div>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="8" /><path d="M12 4v16M4 12h16" strokeDasharray="2 2" /></svg>
                </div>
                <div className="ac-pipe-step">
                  <div>
                    <h4>Per-hazard models</h4>
                    <p>Machine learning models trained separately for each hazard type and intensity threshold.</p>
                  </div>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 3v18M6 8l6-5 6 5M6 15l6 6 6-6" /></svg>
                </div>
                <div className="ac-pipe-step">
                  <div>
                    <h4>Calibrate &amp; publish</h4>
                    <p>Probabilities calibrated against 20+ years of SPC storm reports, then published in the SPC outlook format.</p>
                  </div>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 16l6-8 4 6 6-10" /><path d="M3 20h18" /></svg>
                </div>
              </div>
            </div>
          </section>

          {/* PRODUCT */}
          <section className="ac-section" id="ac-home-product">
            <div className="ac-container">
              <span className="ac-section-label">what you see.</span>
              <h2>Four hazards, multiple thresholds,<br />one familiar visual language.</h2>
              <p className="ac-lead">
                Every run publishes a categorical outlook plus individual hazard maps, laid out in the SPC format meteorologists already know. Overlaid hatching shows Conditional Intensity Groups — where severe weather, if it occurs, is more likely to be significant.
              </p>

              <div className="ac-product-grid">
                <div className="ac-product-hero" onClick={() => openForecast('us', 'categorical', featuredDays.usa)}>
                  <ProductImage src={imgUrl(latest, 'categorical', 'usa', featuredDays.usa, theme)} alt="Categorical USA" />
                  <div className="ac-product-cap">
                    <div>
                      <div className="title">Categorical · USA · Day {featuredDays.usa}</div>
                      <div className="sub">Tornado, hail, and wind composite with CIG hatching</div>
                    </div>
                    <div className="meta">{formatRunLabel(latest)}</div>
                  </div>
                </div>
                <div className="ac-product-side">
                  <div className="ac-product-card" onClick={() => openForecast('eu', 'categorical', featuredDays.eur)}>
                    <ProductImage src={imgUrl(latest, 'categorical', 'eur', featuredDays.eur, theme)} alt="Categorical Europe" />
                    <div className="ac-product-cap">
                      <div>
                        <div className="title">Europe</div>
                        <div className="sub">Mediterranean and continental storms</div>
                      </div>
                      <div className="meta">DAY {featuredDays.eur}</div>
                    </div>
                  </div>
                  <div className="ac-product-card" onClick={() => openForecast('sa', 'categorical', featuredDays.sam)}>
                    <ProductImage src={imgUrl(latest, 'categorical', 'sam', featuredDays.sam, theme)} alt="Categorical South America" />
                    <div className="ac-product-cap">
                      <div>
                        <div className="title">South America</div>
                        <div className="sub">La Plata Basin — world-class severe regime</div>
                      </div>
                      <div className="meta">DAY {featuredDays.sam}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="ac-region-row">
                {[
                  { code: 'eu', id: 'eur', name: 'Europe' },
                  { code: 'ea', id: 'eas', name: 'East Asia' },
                  { code: 'se', id: 'sea', name: 'Southeast Asia' },
                  { code: 'in', id: 'ind', name: 'India' },
                ].map((r) => (
                  <div key={r.code} className="ac-region-card" onClick={() => openForecast(r.code, 'categorical', featuredDays[r.id] || 1)}>
                    <ProductImage src={imgUrl(latest, 'categorical', r.id, featuredDays[r.id] || 1, theme)} alt={`Categorical ${r.name}`} loading="lazy" />
                    <div className="ac-region-cap">
                      <span>{r.name}</span>
                      <span className="meta">DAY {featuredDays[r.id] || 1}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ac-hazard-row">
                {[
                  { id: 'tornado', label: 'Tornado', color: 'var(--haz-tor)' },
                  { id: 'hail', label: 'Hail', color: 'var(--haz-hail)' },
                  { id: 'wind', label: 'Wind', color: 'var(--haz-wind)' },
                  { id: 'lightning', label: 'Lightning', color: 'var(--haz-ltg)' },
                ].map((h) => (
                  <div key={h.id} className="ac-hazard-thumb" onClick={() => openForecast('us', h.id, featuredDays.usa)}>
                    <ProductImage src={imgUrl(latest, h.id, 'usa', featuredDays.usa, theme)} alt={h.label} loading="lazy" />
                    <div className="t">
                      <span>{h.label}</span>
                      <span className="swatch" style={{ background: h.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* CIG */}
          <section className="ac-section" id="ac-home-cig">
            <div className="ac-container">
              <span className="ac-section-label">conditional intensity.</span>
              <div className="ac-cig-grid">
                <div>
                  <h2>Not just <em style={{ fontStyle: 'normal', color: 'var(--muted)' }}>if</em> — but how bad.</h2>
                  <p className="ac-lead">
                    CIG is a second probability, conditional on severe weather occurring. Hatching patterns tell the reader how intense the event is likely to be if it does happen — the difference between &ldquo;a few scattered tornadoes&rdquo; and &ldquo;violent, long-track tornadoes&rdquo;.
                  </p>
                  <div className="ac-cig-levels">
                    <div className="ac-cig-row">
                      <div className="ac-cig-sw d1" />
                      <div><div className="name">Notable</div><div className="desc">Sparse dotting. Intensity a tick above climatology.</div></div>
                    </div>
                    <div className="ac-cig-row">
                      <div className="ac-cig-sw d2" />
                      <div><div className="name">Significant</div><div className="desc">Diagonal hatching. EF2+ tornado, 2″+ hail, 65kt+ wind signals.</div></div>
                    </div>
                    <div className="ac-cig-row">
                      <div className="ac-cig-sw d3" />
                      <div><div className="name">Extreme</div><div className="desc">Cross-hatching. High-end setups — outbreak-level environments.</div></div>
                    </div>
                  </div>
                </div>
                <div className="ac-cig-demo">
                  <ProductImage src={imgUrl(latest, 'tornado', 'usa', featuredDays.usa, theme)} alt="CIG example" loading="lazy" />
                </div>
              </div>
            </div>
          </section>

          {/* DISCLAIMER */}
          <section className="ac-section" id="ac-home-disclaimer">
            <div className="ac-container">
              <span className="ac-section-label">important.</span>
              <div className="ac-disclaimer">
                <div>
                  <span className="kicker">Disclaimer</span>
                  <h3>Not for life-safety decisions.</h3>
                  <p style={{ marginTop: 12 }}>Anvilcast is an independent, experimental system. It does not replace any official weather service.</p>
                </div>
                <div>
                  <p><strong>Use official sources for warnings and watches.</strong> Anvilcast is not affiliated with, endorsed by, or a substitute for any national meteorological service or official forecasting body.</p>
                  <p><strong>Forecasts outside the United States are experimental.</strong> Models were trained primarily on US severe-weather reports. Applying them globally involves meaningful extrapolation.</p>
                  <p><strong>Data terms.</strong> Contains modified Copernicus Climate Change Service information (ECMWF ERA5, CC BY 4.0). WeatherNext data © 2024–2026 Google LLC, used under its terms.</p>
                  <div className="ac-src-row">
                    <span className="ac-chip">ECMWF ERA5</span>
                    <span className="ac-chip">ERA5 reanalysis</span>
                    <span className="ac-chip">SPC storm reports</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* WIDE FOOTER */}
          <></>
        </main>
      )}

      {/* FORECAST */}
      {page === 'forecast' && (
        <AnvilcastForecast
          theme={theme}
          runs={runs}
          run={run}
          onRunChange={setRun}
          regionCode={regionCode}
          onRegionChange={setRegionCode}
          hazard={hazard}
          onHazardChange={setHazard}
          day={day}
          onDayChange={setDay}
          onOpenSpot={openSpot}
        />
      )}

      {/* SPOT */}
      {page === 'spot' && (
        <AnvilcastSpot
          run={run}
          initialLat={spotLoc.lat}
          initialLon={spotLoc.lon}
          initialLabel={spotLoc.label}
          theme={theme}
        />
      )}

      {/* ABOUT */}
      {page === 'about' && (
        <div className="ac-container">
          <div className="ac-about">
            <h1>About Anvilcast</h1>

            <section className="ac-about-section">
              <h2>What is Anvilcast?</h2>
              <p>Anvilcast shows you where severe weather is heading — <strong>up to two weeks out</strong>. Individual probability maps for tornado, hail, damaging wind, and lightning, updated daily, with global coverage.</p>
              <p>Most severe weather outlooks stop at Day 2 or 3. Beyond that, you are left reading model data and guessing. Anvilcast fills the gap: the same kind of hazard-level detail you expect on Day 1, extended through Day 14. If a major severe weather setup is developing 8 days from now, you will see it here first.</p>
              <p>Anvilcast is an independent project rooted in meteorology and data science, built as a contribution to the severe weather community.</p>
            </section>

            <section className="ac-about-section">
              <h2>How it works</h2>
              <p>Anvilcast takes ensemble forecasts from leading AI weather models, processes the atmospheric fields associated with severe convection — instability, shear, moisture, forcing — and runs them through machine learning models trained separately for each hazard type and intensity threshold.</p>
              <p>The system also produces conditional intensity forecasts: given that a hazard is expected, how likely is it to be significant? This lets you distinguish between a marginal day and a potential high-end event, well before traditional outlooks are issued.</p>
              <p>The visual design of Anvilcast follows the Storm Prediction Center&rsquo;s outlook format — the gold standard for communicating severe weather risk. That design language has been developed and refined over decades of operational forecasting and research. Anvilcast uses it because it is familiar, effective, and well understood by the community it serves.</p>
            </section>

            <section className="ac-about-section">
              <h2>Calibration</h2>
              <p>All models were trained on over 20 years of SPC storm reports and atmospheric reanalysis data, then validated against held-out seasons spanning different climate eras. The probabilities are calibrated — when the model says 15%, events occur roughly 15% of the time across many forecasts.</p>
              <p>In retrospective testing, the system captures the key signals of high-impact events — major tornado outbreaks, significant hail episodes, and widespread damaging wind events — at lead times well beyond what is typically available.</p>
            </section>

            <section className="ac-about-section">
              <h2>Get in touch</h2>
              <p>Questions, feedback, bug reports, or just want to say hello: <a href="mailto:contact@anvilcast.com">contact@anvilcast.com</a></p>
              <p>
                Find us on <a href="https://x.com/anvilcast" target="_blank" rel="noopener noreferrer">X</a>,{' '}
                <a href="https://bsky.app/profile/anvilcast.com" target="_blank" rel="noopener noreferrer">Bluesky</a>,{' '}
                <a href="https://instagram.com/anvilcast" target="_blank" rel="noopener noreferrer">Instagram</a>, and{' '}
                <a href="https://threads.net/@anvilcast" target="_blank" rel="noopener noreferrer">Threads</a>. Share your forecasts and tag @anvilcast.
              </p>
            </section>

            <section className="ac-about-section">
              <h2>Frequently asked questions</h2>
              {[
                {
                  q: 'What does a 15% tornado probability mean?',
                  a: 'It means that within the highlighted area, there is approximately a 15% chance of a tornado occurring within 40 km of any given point during that forecast day. These probabilities follow the same framework used by the Storm Prediction Center in their convective outlooks, so they can be interpreted the same way.',
                },
                {
                  q: 'How far ahead can you forecast severe weather?',
                  a: 'Anvilcast produces forecasts through Day 14. Skill is highest on Days 1-3 and decreases with lead time. Longer-range forecasts are best treated as broad guidance — useful for identifying whether a significant severe weather pattern is developing, but not precise enough for specific threat details.',
                },
                {
                  q: 'How often are forecasts updated?',
                  a: 'Every day.',
                },
                {
                  q: 'What is the difference between categorical and individual hazard maps?',
                  a: 'The categorical map shows the overall severe weather risk level (marginal, slight, enhanced, moderate, high) — a composite of all hazards combined. The individual hazard maps (tornado, hail, wind, lightning) show the probability of each specific threat separately. Use categorical for a quick overview and individual maps for detailed threat assessment.',
                },
                {
                  q: 'Are forecasts outside the United States reliable?',
                  a: 'The underlying models were trained primarily on U.S. severe weather reports and atmospheric data. Forecasts for other regions involve extrapolation and should be treated with more caution. The atmospheric physics driving severe convection are universal, but local climatological factors and reporting biases mean that non-U.S. forecasts are experimental.',
                },
                {
                  q: 'What data sources does Anvilcast use?',
                  a: 'Forecasts come from an ensemble of AI weather forecasts. The storm models behind the maps learned from decades of reanalysis, official storm reports and satellite lightning observations.',
                },
              ].map((item) => (
                <details key={item.q} className="ac-faq-item">
                  <summary>{item.q}</summary>
                  <div className="ac-faq-a"><p style={{ margin: 0 }}>{item.a}</p></div>
                </details>
              ))}
            </section>

            <section className="ac-about-section">
              <h2>Important disclaimer</h2>
              <p><strong>Do not use these forecasts to make decisions that affect life or property.</strong> For official severe weather watches, warnings, and advisories, always refer to your local or national meteorological authority.</p>
              <p>Anvilcast is an independent, automated, experimental system. It is not affiliated with, endorsed by, or a substitute for any national weather service, government agency, or official forecasting body in any country.</p>
              <p><strong>Forecasts outside the United States are experimental.</strong> The underlying models were trained primarily on U.S. severe weather reports. Applying them to other regions involves significant extrapolation and should be treated with an extra degree of caution.</p>
              <p>These forecasts are provided as-is for general information, education, and personal interest only. No warranty of any kind is made regarding their accuracy, completeness, or fitness for any purpose. The creator of Anvilcast accepts no liability for any loss, damage, or injury arising from the use of or reliance on these forecasts. Use this site entirely at your own risk.</p>
            </section>

            <section className="ac-about-section" style={{ borderBottom: 'none' }}>
              <h2>Data Sources</h2>
              <p>Contains modified Copernicus Climate Change Service information. ECMWF ERA5 data under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. WeatherNext data © 2024–2026 Google LLC, used under its terms.</p>
            </section>
          </div>
        </div>
      )}

      {/* Bottom Footer */}
      <></>
    </div>
  );
};
