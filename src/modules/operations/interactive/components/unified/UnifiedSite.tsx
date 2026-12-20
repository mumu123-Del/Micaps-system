import { ProductImage } from '@/components/ProductImage';
import React, { useCallback, useEffect, useState } from 'react';





import { WindySite, type WindyLocation } from '../windy/WindySite';
import { WINDY_ALTITUDES, WINDY_LAYERS } from '../windy/windyConfig';
import { AnvilcastForecast } from '../anvilcast/AnvilcastForecast';
import { AnvilcastSpot } from '../anvilcast/AnvilcastSpot';
import { StormCenterSite } from '../storm/StormCenterSite';
import { PanditaBrainWidget } from '../pandita/PanditaBrainWidget';
import { PanditaChinaDashboard } from '../pandita/PanditaChinaDashboard';
import { PanditaJapanDashboard } from '../pandita/PanditaJapanDashboard';
import { PanditaSolarWeather } from '../pandita/PanditaSolarWeather';
import { PanditaMagnetometer } from '../pandita/PanditaMagnetometer';
import { PanditaEuropeMonitor } from '../pandita/PanditaEuropeMonitor';
import { PanditaGlobalReports } from '../pandita/PanditaGlobalReports';
import { PanditaSpainReport } from '../pandita/PanditaSpainReport';
import { PanditaDisasterReport } from '../pandita/PanditaDisasterReport';
import { PanditaExplore } from '../pandita/PanditaExplore';
import { GeoAiConsole } from '../pandita/PanditaSubViews';
import { FALLBACK_RUN, fetchLatest, formatRunLabel, imgUrl } from '../../data/anvilcast';

type EarthTab =
  | 'brain' | 'china' | 'japan' | 'solar' | 'mag' | 'europe'
  | 'reports' | 'spain' | 'report' | 'explore' | 'geoai';

const EARTH_TABS: Array<{ id: EarthTab; label: string }> = [
  { id: 'brain', label: '🧠 Brain 7-Signal' },
  { id: 'china', label: '🇨🇳 China · 34 regions' },
  { id: 'japan', label: '🗾 Japan' },
  { id: 'solar', label: '☀️ Solar / Space Wx' },
  { id: 'mag', label: '🧲 Magnetometer' },
  { id: 'europe', label: '🌍 Europe Monitor' },
  { id: 'reports', label: '🌐 Global Reports' },
  { id: 'spain', label: '🇪🇸 Spain Parcel' },
  { id: 'report', label: '📄 Risk Report' },
  { id: 'explore', label: '► 3D Simulations' },
  { id: 'geoai', label: '🗣 GeoAI Console' },
];

const NAV = [
  { id: 'studio', label: '地图工作室' },
  { id: 'severe', label: '强天气展望' },
  { id: 'earth', label: '地球与空间' },
  { id: 'storm', label: '风暴中心' },
  { id: 'reference', label: '参考与声明' },
];

const FAQ = [
  ['What does a 15% tornado probability mean?', 'Within the highlighted area there is roughly a 15% chance of a tornado within 40 km of any given point during that forecast day — the same framework the Storm Prediction Center uses.'],
  ['How far ahead can you forecast severe weather?', 'Anvilcast publishes through Day 14. Skill is highest on Days 1–3 and decreases with lead time; longer ranges are broad guidance.'],
  ['How often are forecasts updated?', 'The upstream Anvilcast run pointer is refreshed daily (four model cycles); this workbench re-reads it on load and can be re-synced from the studio.'],
  ['Categorical vs individual hazard maps?', 'Categorical is the combined risk level (TSTM → HIGH). Individual hazard maps show the probability of each specific threat.'],
  ['Are forecasts outside the United States reliable?', 'The upstream models were trained mainly on US storm reports, so non-US outlooks are experimental. The NWP grid values shown here are global.'],
  ['Where do the numbers come from?', 'Categorical levels are read from the published Anvilcast outlook PNGs; probability bars, peak locations and CAPE/shear values are computed from live Open-Meteo NWP fields.'],
];

export const UnifiedSite: React.FC = () => {
  /* ── shared location picked on the map ── */
  const [loc, setLoc] = useState<WindyLocation>({ lat: 35.68, lon: 139.69, label: 'Tokyo, Japan' });
  const handlePick = useCallback((p: WindyLocation) => {
    setLoc((prev) =>
      Math.abs(prev.lat - p.lat) < 1e-4 && Math.abs(prev.lon - p.lon) < 1e-4 && prev.label === p.label ? prev : p
    );
  }, []);

  /* ── Anvilcast state ── */
  const [run, setRun] = useState(FALLBACK_RUN);
  const [runs, setRuns] = useState<string[]>([FALLBACK_RUN]);
  const [regionCode, setRegionCode] = useState('us');
  const [hazard, setHazard] = useState('categorical');
  const [day, setDay] = useState(1);

  /* ── Earth console tab ── */
  const [earthTab, setEarthTab] = useState<EarthTab>('brain');

  useEffect(() => {
    let active = true;
    fetchLatest().then((d) => {
      if (!active) return;
      setRun(d.currentRun);
      setRuns(d.runs);
    });
    return () => { active = false; };
  }, []);

  // Support deep links: #developer lands on the storm developer card
  useEffect(() => {
    if (window.location.hash.toLowerCase() !== '#developer') return;
    const t = window.setTimeout(() => {
      document.getElementById('developer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 500);
    return () => window.clearTimeout(t);
  }, []);

  const scrollToId = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 62;
    window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  const openSpot = useCallback((lat: number, lon: number, label: string) => {
    setLoc({ lat, lon, label });
    scrollToId('uni-spot');
  }, [scrollToId]);

  const reportAddress = `${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)}`;

  return (
    <div className="uni-page">
      {/* ── ONE sticky header for everything ── */}
      <header className="uni-header">
        <div className="uni-header-inner">
          <a className="uni-brand" href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="uni-brand-mark">◈</span>
            <span className="uni-brand-text">StormGrid <span style={{ color: '#7f8fa0', fontWeight: 500 }}>· One Page</span></span>
          </a>
          <nav className="uni-nav" aria-label="Sections">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => scrollToId(n.id)}>{n.label}</button>
            ))}
          </nav>
          <button className="uni-loc-chip" title="Location picked on the map — shared by the point forecast and report tabs" onClick={() => scrollToId('severe')}>
            <span>📍</span><span>{loc.label} · {loc.lat.toFixed(2)}°, {loc.lon.toFixed(2)}°</span>
          </button>
        </div>
      </header>

      <div id="top" />

      {/* ── HERO ── */}
      <section className="uni-hero">
        <div className="uni-hero-inner">
          <div>
            <p className="uni-kicker">ONE PAGE · FOUR STATIONS · LIVE DATA</p>
            <h1>
              Weather map, severe outlooks, geohazards and the storm bot — <em>one workbench.</em>
            </h1>
            <p className="uni-hero-lead">
              Everything from the four separate tools now lives on a single continuous page: the Windy-style interactive model map,
              Anvilcast&apos;s 14-day SPC outlooks, Pandita&apos;s geohazard / space-weather consoles and 风暴中心 (风暴观察AI机器人🤖).
              Pick any point on the map above and the point forecast, risk report and console tools below all follow it.
            </p>
            <div className="uni-hero-actions">
              <button className="uni-btn primary" onClick={() => scrollToId('studio')}>🗺 打开地图工作室</button>
              <button className="uni-btn" onClick={() => scrollToId('severe')}>⛈ 强天气展望</button>
              <button className="uni-btn" onClick={() => scrollToId('earth')}>🌍 地球与空间</button>
              <button className="uni-btn" onClick={() => scrollToId('storm')}>🤖 风暴中心</button>
            </div>
          </div>
          <div className="uni-stats">
            {[
              [`${WINDY_LAYERS.length}`, `weather layers · ${WINDY_ALTITUDES.length} altitude levels`],
              ['6', 'forecast models (ECMWF · GFS · ICON · JMA · GEM)'],
              ['26 × 14', 'regions × forecast days'],
              ['7', 'live hazard feeds · 20+ public APIs'],
            ].map(([v, l]) => (
              <div className="uni-stat" key={l}><b>{v}</b><span>{l}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 01 · UNIFIED MAP STUDIO (Windy engine) ── */}
      <section id="studio" className="uni-section">
        <div className="uni-sec-head uni-sec-head-wide">
          <span className="uni-sec-label">01 — weather studio</span>
          <h2>Interactive forecast map, particles and {WINDY_LAYERS.length} weather layers.</h2>
          <p>
            {WINDY_LAYERS.length} real layers across 8 categories (radar &amp; satellite, wind &amp; jet stream, rain/thunder/snow &amp; accumulations,
            temperature/humidity/pressure, clouds &amp; aviation, waves/swell/currents/tide, air quality/dust/pollen, drought/fire/soil),
            {WINDY_ALTITUDES.length} altitude levels (SFC to 150 hPa / FL450), 2D/3D globe toggle, split-screen layer/model compare curtain,
            live VFR/IFR airport markers, custom weather alerts, route planner with ETA weather &amp; GPX/KML export, and a 10-day 7-tab point forecast drawer.
          </p>
        </div>
        <div className="uni-note">
          <span>ⓘ Click anywhere on the map → the picked location is shared with the Spot forecast and Risk Report below.</span>
          <span>◆ Route planner, units (kt/ms/kmh/mph · °C/°F · hPa/inHg · mm/in) and time-zone selector are in the studio toolbar.</span>
        </div>
        <div className="uni-studio-wrap">
          <WindySite onPick={handlePick} height="100%" />
        </div>
      </section>

      {/* ── 02 · ANVILCAST (severe outlooks + spot + CIG) ── */}
      <section id="severe" className="uni-section">
        <div className="ac-root uni-embed-ac" data-theme="dark">
          <div className="ac-container" style={{ paddingTop: 40, paddingBottom: 4 }}>
            <span className="ac-section-label">02 — severe weather outlooks.</span>
            <h2>Anvilcast — tornado, hail &amp; wind probability, 14 days out.</h2>
            <p className="ac-lead">
              SPC-style outlooks for 26 regions. Pick a region, hazard and forecast day: the outlook map is straight from the published run,
              its categorical level is read from the image itself, and the probability bars / peak location are computed from the live NWP field.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              {['26 regions', '14 forecast days', '6 core + 8 trial layers', '2×2 hazard quad view', 'History compare', 'Spot forecast'].map((c) => (
                <span key={c} className="ac-chip mono">{c}</span>
              ))}
            </div>
          </div>

          <AnvilcastForecast
            theme="dark"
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

          <div id="uni-spot" />
          <div className="ac-container" style={{ marginTop: 50 }}>
            <span className="ac-section-label">point forecast.</span>
            <h2>Spot forecast for the shared location.</h2>
            <p className="ac-lead">
              Set the point by clicking in the weather studio above, or search / click the map here. Values are bilinearly sampled from the
              NWP fields over 14 days at 3-hour resolution.
            </p>
          </div>
          <AnvilcastSpot
            key={`${loc.lat.toFixed(3)},${loc.lon.toFixed(3)}`}
            run={run}
            initialLat={loc.lat}
            initialLon={loc.lon}
            initialLabel={loc.label}
            theme="dark"
          />

          {/* CIG + disclaimer, kept with the outlook */}
          <div className="ac-container" style={{ paddingTop: 28, paddingBottom: 40 }}>
            <div className="ac-cig-grid">
              <div>
                <span className="ac-section-label">conditional intensity.</span>
                <h2>Not just <em style={{ fontStyle: 'normal', color: 'var(--muted)' }}>if</em> — but how bad.</h2>
                <p className="ac-lead">
                  CIG is a second probability, conditional on severe weather occurring. Hatching tells the reader how intense an event is
                  likely to be if it happens — scattered tornadoes versus long-track violent ones.
                </p>
                <div className="ac-cig-levels">
                  <div className="ac-cig-row">
                    <div className="ac-cig-sw d1" />
                    <div><div className="name">Notable</div><div className="desc">Sparse dotting. Intensity a tick above climatology.</div></div>
                  </div>
                  <div className="ac-cig-row">
                    <div className="ac-cig-sw d2" />
                    <div><div className="name">Significant</div><div className="desc">Diagonal hatching. EF2+ tornado, 2″+ hail, 65 kt+ wind signals.</div></div>
                  </div>
                  <div className="ac-cig-row">
                    <div className="ac-cig-sw d3" />
                    <div><div className="name">Extreme</div><div className="desc">Cross-hatching. High-end setups — outbreak-level environments.</div></div>
                  </div>
                </div>
              </div>
              <div className="ac-cig-demo">
                <ProductImage src={imgUrl(FALLBACK_RUN, 'tornado', 'usa', 1, 'dark')} alt="CIG example" loading="lazy" />
              </div>
            </div>

            <div className="ac-disclaimer" style={{ marginTop: 30 }}>
              <div>
                <span className="kicker">Disclaimer</span>
                <h3>Not for life-safety decisions.</h3>
                <p style={{ marginTop: 12 }}>Anvilcast is an independent, experimental system. It does not replace any official weather service.</p>
              </div>
              <div>
                <p><strong>Use official sources for warnings and watches.</strong> Not affiliated with, endorsed by, or a substitute for any national meteorological service or official forecasting body.</p>
                <p><strong>Forecasts outside the United States are experimental.</strong> Models were trained primarily on US severe-weather reports; global application involves extrapolation.</p>
                <p><strong>Data terms.</strong> Contains modified Copernicus Climate Change Service information (ECMWF ERA5, CC BY 4.0). WeatherNext data © 2024–2026 Google LLC, used under its terms.</p>
                <div className="ac-src-row">
                  <span className="ac-chip">ECMWF ERA5</span>
                  <span className="ac-chip">ERA5 reanalysis</span>
                  <span className="ac-chip">SPC storm reports</span>
                  <span className="ac-chip">Open-Meteo NWP</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 03 · EARTH & SPACE CONSOLE (Pandita) ── */}
      <section id="earth" className="uni-section uni-embed-pd">
        <div className="pd-root">
          <div className="pd-container">
            <span className="uni-sec-label" style={{ color: '#00e6e6' }}>03 — earth &amp; space intelligence</span>
            <h2 className="pd-section-title" style={{ marginTop: 4 }}>Pandita-style geohazard consoles, live.</h2>
            <p className="pd-section-desc">
              Eleven live tools in one tab deck: 7-signal Brain dashboard, China 34-region monitor, Japan seismic dashboard, NOAA space weather,
              global magnetometers, Europe hazard monitor, 242-country risk reports, Spanish parcel analysis, report generator, interactive 3D
              simulations and the GeoAI console. Current shared point: <strong>{loc.label}</strong>.
            </p>

            <div className="uni-tabs" role="tablist" aria-label="Earth console">
              {EARTH_TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={earthTab === t.id}
                  className={`uni-tab ${earthTab === t.id ? 'on' : ''}`} onClick={() => setEarthTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="pd-panel" style={{ marginBottom: 20 }}>
              {earthTab === 'brain' && <PanditaBrainWidget height={590} />}
              {earthTab === 'china' && <PanditaChinaDashboard />}
              {earthTab === 'japan' && <PanditaJapanDashboard />}
              {earthTab === 'solar' && <PanditaSolarWeather />}
              {earthTab === 'mag' && <PanditaMagnetometer />}
              {earthTab === 'europe' && <PanditaEuropeMonitor />}
              {earthTab === 'reports' && <PanditaGlobalReports />}
              {earthTab === 'spain' && <PanditaSpainReport />}
              {earthTab === 'report' && (
                <PanditaDisasterReport key={reportAddress} initialAddress={reportAddress} />
              )}
              {earthTab === 'explore' && <PanditaExplore />}
              {earthTab === 'geoai' && <GeoAiConsole />}
            </div>

            {/* packages strip */}
            <h3 className="pd-section-title" style={{ fontSize: 22, marginTop: 26 }}>Data packages</h3>
            <div className="pd-grid-3">
              <div className="pd-pkg">
                <span className="pd-pkg-badge cyan">Underwriting Suite</span>
                <div className="pname">Underwriting Intelligence</div>
                <div className="tagline">API key for direct programmatic access</div>
                <ul>
                  <li><span className="chk">✓</span> 1,000 requests/day to raw USGS / NOAA / magnetometer streams</li>
                  <li><span className="chk">✓</span> Property risk engine for any address, callable from your systems</li>
                  <li><span className="chk">✓</span> Spanish parcel report by cadastral reference, batch-callable</li>
                  <li><span className="chk">✓</span> Unlimited disaster report PDF generation</li>
                </ul>
                <button className="pd-pkg-btn" onClick={() => setEarthTab('report')}>📄 Generate a Risk Report →</button>
              </div>
              <div className="pd-pkg">
                <span className="pd-pkg-badge pink">Forensic Report</span>
                <div className="pname">Risk Evidence Report</div>
                <div className="tagline">Independent validation for rejected policies or claims</div>
                <ul>
                  <li><span className="chk">✓</span> Retrieval for a specific location &amp; date window</li>
                  <li><span className="chk">✓</span> Independent event-severity validation with source citations</li>
                  <li><span className="chk">✓</span> Historical benchmark comparison, plain-language summary</li>
                  <li><span className="chk">✓</span> Downloadable HTML / PDF / JSON annex</li>
                </ul>
                <button className="pd-pkg-btn" onClick={() => setEarthTab('report')}>📊 Open Report Generator →</button>
              </div>
              <div className="pd-pkg">
                <span className="pd-pkg-badge gold">Enterprise</span>
                <div className="pname">Custom Enterprise</div>
                <div className="tagline">Tailored for large portfolios and complex integrations</div>
                <ul>
                  <li><span className="chk">✓</span> 20,000+ requests/day, custom limits negotiable</li>
                  <li><span className="chk">✓</span> White-label reports, custom risk models and scoring</li>
                  <li><span className="chk">✓</span> Dedicated support channel · on-premise deployment</li>
                  <li><span className="chk">✓</span> All Underwriting Intelligence features included</li>
                </ul>
                <a className="pd-pkg-btn" href="mailto:contact@panditadata.com?subject=Enterprise%20access">📩 Contact Data Agent →</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 04 · 风暴中心 (storm bot + developer + regional maps) ── */}
      <section id="storm" className="uni-section uni-embed-storm">
        <div className="uni-sec-head uni-sec-head-wide">
          <span className="uni-sec-label">04 — 风暴中心 · 风暴观察AI机器人🤖</span>
          <h2>中文严重天气展望站：开发者卡片、AI 机器人问答与七大区域实时展望图。</h2>
          <p>
            开发者「风暴观察AI机器人🤖」的完整栏目都在本页：抖音火山号 75405936146、小红书号 27481685988；机器人支持实时数据与示例两种模式；
            下方还包含 14 天展望、美国 / 东亚 / 南美洲 / 澳大利亚 / 新西兰 / 全球 / 欧洲 的 13 图层展望图、CIG 条件强度与避险提醒。
          </p>
        </div>
        <StormCenterSite embedded />
      </section>

      {/* ── 05 · REFERENCE ── */}
      <section id="reference" className="uni-section" style={{ background: '#070a0e' }}>
        <div className="uni-sec-head uni-sec-head-wide">
          <span className="uni-sec-label">05 — reference &amp; disclosures</span>
          <h2>About, FAQ, data sources and disclaimers.</h2>
          <p>这四套能力原本分布在四个独立页面，现在共用一套外壳、一个地点选择器与一份数据来源声明。</p>
        </div>
        <div className="uni-ref">
          <div>
            <h3>About Anvilcast</h3>
            <p>
              Anvilcast shows where severe weather is heading up to two weeks out: individual probability maps for tornado, hail, damaging wind
              and lightning, updated daily, with global coverage. It fills the gap between Day 1–3 official outlooks and raw model output.
            </p>
            {FAQ.map(([q, a]) => (
              <details className="uni-faq-item" key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
          <div>
            <h3>Important disclaimer</h3>
            <p>
              <strong>Do not use these forecasts to make decisions that affect life or property.</strong> For official severe-weather watches,
              warnings and advisories, always refer to your local or national meteorological authority.
            </p>
            <p>
              This workbench is an independent, automated, experimental collection of tools. It is not affiliated with, endorsed by, or a substitute
              for any national weather service, government agency or official forecasting body in any country.
            </p>
            <p style={{ color: '#e2b96b' }}>
              重要：本页不能用于生命安全决策。遇到强天气，请第一时间查看当地气象部门的预警，并按官方指引避险。
            </p>
            <p>
              美国以外地区的预报属于实验性质；中国 / 东亚展望仅作演示参考，不能替代中国气象局、日本气象厅等官方机构的预警。
            </p>
            <p>Data are provided as-is for general information, education and personal interest. No warranty of accuracy is made.</p>
          </div>
          <div>
            <h3>Data sources &amp; credits</h3>
            <p>
              Anvilcast outlook imagery &amp; run pointer: <a href="https://anvilcast.com" target="_blank" rel="noopener noreferrer">anvilcast.com</a>.
              Contains modified Copernicus Climate Change Service information (ECMWF ERA5, CC BY 4.0); WeatherNext data © 2024–2026 Google LLC.
            </p>
            <p>
              Weather model grids, marine, air quality, GloFAS discharge, ERA5 archive and elevation: Open-Meteo. Radar imagery: RainViewer.
              Satellite IR: NASA GIBS. Events: NASA EONET. Earthquakes: USGS. Space weather: NOAA SWPC. Japan seismic: P2PQuake.
              France hazards: Géorisques (BRGM). Germany weather: DWD via Bright Sky. Geocoding: Photon / OpenStreetMap.
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
              Latest Anvilcast run read: {formatRunLabel(run)} · {runs.length} runs available.
            </p>
          </div>
        </div>
      </section>

      <footer className="uni-footer">
        ◈ StormGrid · One Page — Windy engine · Anvilcast · Pandita-style geohazard consoles · 风暴中心 / 风暴观察AI机器人🤖 · 实验性系统，生命安全以官方预警为准
      </footer>

      <button className="uni-top-btn" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>
    </div>
  );
};

export default UnifiedSite;
