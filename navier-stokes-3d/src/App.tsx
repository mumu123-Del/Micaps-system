import { useCallback, useState } from 'react';
import type { ViewId } from './components/controls';
import { Derivation } from './components/Derivation';
import { BlowupView } from './views/BlowupView';
import { FlowView } from './views/FlowView';

export default function App() {
  const [view, setView] = useState<ViewId>('flow');
  // 爆破场景首次打开时才创建，之后保留状态
  const [visited, setVisited] = useState(false);
  const [sheet, setSheet] = useState<string | null>(null);

  const go = useCallback((v: ViewId) => {
    setView(v);
    if (v === 'blowup') setVisited(true);
    // 两个视图各有一份切换按钮，切换后把焦点交给可见的那一个
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('.view-root:not([hidden]) .switch [aria-pressed="true"]')
        ?.focus({ preventScroll: true }),
    );
  }, []);

  return (
    <div className="app">
      <FlowView active={view === 'flow'} covered={sheet !== null} onView={go} onSheet={() => setSheet('newton')} />
      {visited && (
        <BlowupView active={view === 'blowup'} covered={sheet !== null} onView={go} onSheet={setSheet} />
      )}
      <Derivation section={sheet} onClose={() => setSheet(null)} />
    </div>
  );
}
