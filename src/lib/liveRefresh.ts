'use client';

import { useEffect, useRef, useState } from 'react';

export const LIVE_REFRESH = { weather: 300_000, diagnostic: 300_000, records: 60_000, archive: 60_000 } as const;

// Poll only the visible page, without overlapping requests. Recheck after waking if due.
export function useLivePoll(run: (signal: AbortSignal) => void | Promise<void>, intervalMs: number, enabled = true, immediate = true, resetKey?: string | number) {
  const latest = useRef(run);
  useEffect(() => { latest.current = run; }, [run]);
  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let due = Date.now() + (immediate ? 0 : intervalMs);
    const check = () => {
      clearTimeout(timer);
      if (controller.signal.aborted || running || document.visibilityState === 'hidden') return;
      timer = setTimeout(async () => {
        if (controller.signal.aborted || document.visibilityState === 'hidden') return;
        running = true;
        try { await latest.current(controller.signal); }
        catch (error) { if (!controller.signal.aborted) console.warn('Live refresh failed', error); }
        finally {
          running = false;
          due = Date.now() + intervalMs;
          check();
        }
      }, Math.max(0, due - Date.now()));
    };
    document.addEventListener('visibilitychange', check);
    check();
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', check); };
  }, [intervalMs, enabled, immediate, resetKey]);
}

type Snapshot<T> = { url: string; data?: T; error?: string };

export function useLiveResource<T>(url: string | null, intervalMs: number, revision = 0, timeoutMs = 60_000) {
  const [snapshot, setSnapshot] = useState<Snapshot<T> | null>(null);
  useLivePoll(async signal => {
    if (!url) return;
    try {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
      const data: T = await res.json();
      if (!signal.aborted) setSnapshot({ url, data });
    } catch (err) {
      if (!signal.aborted) setSnapshot(prev => ({ url, data: prev?.url === url ? prev.data : undefined, error: err instanceof Error ? err.message : '读取失败' }));
    }
  }, intervalMs, Boolean(url), true, `${url}:${revision}`);
  const current = snapshot?.url === url ? snapshot : null;
  return { data: current?.data ?? null, error: current?.error ?? null, loading: Boolean(url && !current) };
}
