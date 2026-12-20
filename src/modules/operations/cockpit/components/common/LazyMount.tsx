import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useRef, useState } from 'react';

interface Props {
  id?: string;
  children: React.ReactNode;
  minHeight?: number;
  rootMargin?: string;
  eager?: boolean;
  label?: string;
}

/**
 * Delays mounting heavy sections (Leaflet maps & live API fetches) until the
 * user scrolls close to them, preventing burst Open-Meteo 429s and keeping
 * initial single-page load fast and responsive.
 */
export const LazyMount: React.FC<Props> = ({
  id,
  children,
  minHeight = 260,
  rootMargin = '380px',
  eager = false,
  label = '滚动至此自动加载实时数据…',
}) => {
  const [mounted, setMounted] = useState(eager);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => afterCommit(() => {
    if (eager) {
      setMounted(true);
      return;
    }
    if (mounted || !ref.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMounted(true);
          obs.disconnect();
        }
      },
      { rootMargin }
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }), [eager, mounted, rootMargin]);

  return (
    <div id={id} ref={ref} style={{ scrollMarginTop: 52 }}>
      {mounted ? children : (
    <div
      style={{
        minHeight,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        borderRadius: 14,
        border: '1px dashed var(--u-border, rgba(148,184,218,0.22))',
        background: 'var(--u-surface, #101d2c)',
        color: 'var(--u-muted, #8fa8c0)',
        fontSize: 13,
      }}
    >
      <span>⏳ {label}</span>
      <button
        type="button"
        className="u-btn"
        onClick={() => setMounted(true)}
      >
        立即加载
      </button>
    </div>
      )}
    </div>
  );
};
