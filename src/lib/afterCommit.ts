// Start work after the current commit. A superseded mount must neither issue
// requests nor reset state. Preserve the original effect's resource cleanup.
export function afterCommit(start: () => void | (() => void)) {
  let cancelled = false;
  let cleanup: void | (() => void);
  queueMicrotask(() => {
    if (!cancelled) cleanup = start();
  });
  return () => {
    cancelled = true;
    cleanup?.();
  };
}
