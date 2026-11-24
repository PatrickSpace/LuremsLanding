// Geometry is compared with the smaller of element and viewport, so tall mobile
// sections can qualify. Background tabs and obscured inline content cannot qualify.
export function observeExposure(element, onView, {dwellMs = 1000, allowed = () => true, once = true} = {}) {
  if (!element || typeof window === 'undefined') return () => {};
  let timer;
  let frame;
  let finished = false;
  function visible() {
    if (document.visibilityState !== 'visible' || !allowed() || !element.isConnected || !element.getClientRects().length) return false;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) === 0) return false;
    }
    const r = element.getBoundingClientRect();
    const height = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 68));
    const width = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
    return r.width > 0 && r.height > 0 && height >= Math.min(r.height, window.innerHeight - 68) * .6 && width >= Math.min(r.width, window.innerWidth) * .6;
  }
  function check() {
    frame = undefined;
    if (finished) return;
    if (!visible()) {clearTimeout(timer); timer = undefined; return;}
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (!visible()) return;
      if (once) {finished = true; cleanup();}
      try {onView();} catch { /* Observation is optional. */ }
    }, dwellMs);
  }
  function schedule() {if (frame === undefined) frame = requestAnimationFrame(check);}
  // Mutation catches modal presentation/dismissal without waiting for a scroll.
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden']});
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  function cleanup() {
    clearTimeout(timer); cancelAnimationFrame(frame); observer.disconnect();
    window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule);
    document.removeEventListener('visibilitychange', schedule);
  }
  schedule();
  return () => {finished = true; cleanup();};
}
