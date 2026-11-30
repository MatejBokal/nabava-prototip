import { describe, expect, it } from 'vitest';
import { keyboardOffset } from './keyboardOffset';

describe('keyboardOffset', () => {
  it('follows the visible area while the keyboard is open', () => {
    expect(keyboardOffset({ height: 400, offsetTop: 210.4, scale: 1 }, 750)).toBe(210);
  });

  it('is zero without a keyboard, even if the browser leaves a stale offset', () => {
    expect(keyboardOffset({ height: 750, offsetTop: 24, scale: 1 }, 750)).toBe(0);
    expect(keyboardOffset({ height: 665, offsetTop: 20, scale: 1 }, 750)).toBe(0);
  });

  it('ignores pinch zoom and overscroll', () => {
    expect(keyboardOffset({ height: 375, offsetTop: 100, scale: 2 }, 750)).toBe(0);
    expect(keyboardOffset({ height: 400, offsetTop: -30, scale: 1 }, 750)).toBe(0);
  });
});
