
import { BusinessText } from '@/modules/operations/BusinessText';
import { useBusinessLanguage } from '@/modules/operations/BusinessLanguage';
import React, { useMemo, useState } from 'react';
import {
  LAYER_GROUPS,
  WINDY_LAYERS,
  buildGradientCss,
  type WindyLayerGroup,
  type WindyLayerId,
} from './windyConfig';

export interface DisplayOverlays {
  particles: boolean;
  heatmap: boolean;
  isobars: boolean;
  gridValues: boolean;
  airports: boolean;
  storms: boolean;
  fires: boolean;
  quakes: boolean;
  spots: boolean;
}

interface Props {
  open: boolean;
  activeLayer: WindyLayerId;
  pinned: WindyLayerId[];
  overlays: DisplayOverlays;
  onSelectLayer: (id: WindyLayerId) => void;
  onTogglePin: (id: WindyLayerId) => void;
  onResetPins: () => void;
  onToggleOverlay: (key: keyof DisplayOverlays) => void;
  onClose: () => void;
}

export const WindyLayerDrawer: React.FC<Props> = ({
  open,
  activeLayer,
  pinned,
  overlays,
  onSelectLayer,
  onTogglePin,
  onResetPins,
  onToggleOverlay,
  onClose,
}) => {
  const language = useBusinessLanguage();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<WindyLayerGroup | 'all'>('all');

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return WINDY_LAYERS.filter((l) => {
      if (group !== 'all' && l.group !== group) return false;
      if (!s) return true;
      return (
        l.label.toLowerCase().includes(s) ||
        l.labelCn.toLowerCase().includes(s) ||
        l.desc.toLowerCase().includes(s) ||
        l.id.toLowerCase().includes(s)
      );
    });
  }, [q, group]);

  if (!open) return null;

  return (
    <div className="wd-layers-drawer" role="dialog" aria-label="All weather layers">
      <div className="wd-ld-head">
        <div>
          <strong style={{ color: '#fff', fontSize: 14 }}><BusinessText text="All Weather Layers (" />{WINDY_LAYERS.length})</strong>
          <div style={{ fontSize: 10.5, color: 'rgba(226,234,242,0.65)' }}><BusinessText text="Click to activate · ★ to pin on the right rail" /></div>
        </div>
        <button className="wd-mini-icon-btn" onClick={onClose} title="Close">✕</button>
      </div>

      <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${WINDY_LAYERS.length} layers (e.g. fog, swell, dust, 湍流, 火险)…`}
          className="wd-ld-search"
        />
        <div className="wd-ld-groups">
          <button className={`wd-chip ${group === 'all' ? 'active' : ''}`} onClick={() => setGroup('all')}><BusinessText text="All (" />{WINDY_LAYERS.length})
          </button>
          {LAYER_GROUPS.map((g) => {
            const cnt = WINDY_LAYERS.filter((l) => l.group === g.id).length;
            return (
              <button
                key={g.id}
                className={`wd-chip ${group === g.id ? 'active' : ''}`}
                onClick={() => setGroup(g.id)}
              >
                {g.icon} <BusinessText text={language==='zh'?g.labelCn:g.label} /> ({cnt})
              </button>
            );
          })}
        </div>
      </div>

      <div className="wd-ld-body">
        {LAYER_GROUPS.filter((g) => group === 'all' || group === g.id).map((g) => {
          const list = filtered.filter((l) => l.group === g.id);
          if (!list.length) return null;
          return (
            <div key={g.id} style={{ marginBottom: 14 }}>
              <div className="wd-ld-gtitle">
                <span>{g.icon} <BusinessText text={g.label} /></span>
                <span style={{ opacity: 0.6 }}>{g.labelCn} · {list.length}</span>
              </div>
              <div className="wd-ld-grid">
                {list.map((l) => {
                  const isActive = l.id === activeLayer;
                  const isPinned = pinned.includes(l.id);
                  return (
                    <div
                      key={l.id}
                      className={`wd-ld-card ${isActive ? 'active' : ''}`}
                      onClick={() => onSelectLayer(l.id)}
                      title={l.desc}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <span>{l.icon}</span>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><BusinessText text={language==='zh'?l.labelCn:l.label} /></span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); onTogglePin(l.id); }}
                          style={{
                            background: 'none', border: 'none', cursor: 'pointer', padding: '0 2px',
                            color: isPinned ? '#ffb74d' : 'rgba(255,255,255,0.28)', fontSize: 13,
                          }}
                          title={isPinned ? 'Unpin from rail' : 'Pin to rail'}
                        >
                          <BusinessText text={isPinned ? '★' : '☆'} />
                        </button>
                      </div>
                      <div style={{ fontSize: 10, color: 'rgba(226,234,242,0.62)', display: 'flex', justifyContent: 'space-between', margin: '2px 0 4px' }}>
                        <span><BusinessText text={l.label} /></span>
                        <span className="mono" style={{ fontSize: 9, opacity: 0.7 }}>{l.fetchGroup}</span>
                      </div>
                      <div style={{ height: 4, borderRadius: 99, background: buildGradientCss(l), opacity: 0.9 }} />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Display on map overlays */}
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <div className="wd-ld-gtitle"><span><BusinessText text="🗺 Display on Map (Overlays &amp; POIs)" /></span></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {([
              ['particles', '≈ Particles'],
              ['heatmap', '🎨 Color overlay'],
              ['isobars', '〰 Pressure isolines'],
              ['gridValues', '🔢 Grid values'],
              ['airports', '✈️ Airports (VFR/IFR)'],
              ['storms', '🌀 Active storms'],
              ['fires', '🔥 Active fires'],
              ['quakes', '🌎 Earthquakes (USGS)'],
              ['spots', '🏄 Surf & Paragliding'],
            ] as Array<[keyof DisplayOverlays, string]>).map(([k, lbl]) => (
              <button
                key={k}
                className={`wd-chip ${overlays[k] ? 'active' : ''}`}
                onClick={() => onToggleOverlay(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            className="wd-chip"
            style={{ marginTop: 10, opacity: 0.8 }}
            onClick={onResetPins}
          ><BusinessText text="↺ Reset pinned rail layers" /></button>
        </div>
      </div>
    </div>
  );
};
