const MIN_KEYBOARD_HEIGHT = 120;

/**
 * How far the visible area has been pushed down the page by the on-screen
 * keyboard. 0 when there is no keyboard (the browser bar alone is smaller than
 * the threshold) or when the user pinch-zoomed.
 */
export function keyboardOffset(
  vv: Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>,
  layoutHeight: number,
): number {
  if (Math.abs(vv.scale - 1) > 0.01) return 0;
  if (layoutHeight - vv.height < MIN_KEYBOARD_HEIGHT) return 0;
  return Math.max(0, Math.round(vv.offsetTop));
}

/**
 * Phones slide the whole page up to make room for the keyboard, which takes
 * sticky headers off screen. Publishes that shift as --kb-top so they can follow.
 */
export function trackKeyboardOffset() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let last = 0;
  const update = () => {
    const next = keyboardOffset(vv, root.clientHeight);
    if (next === last) return;
    last = next;
    root.style.setProperty('--kb-top', `${next}px`);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  window.addEventListener('scroll', update, { passive: true });
  update();
}
