import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIOS, preventIOSFocusZoom, smsHref } from './device';

const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 };
const ipad = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 };
const mac = { ...ipad, maxTouchPoints: 0 };
const android = { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', platform: 'Linux armv81', maxTouchPoints: 5 };

afterEach(() => vi.unstubAllGlobals());

describe('device', () => {
  it('recognises iOS devices only', () => {
    expect([iphone, ipad, mac, android].map(n => isIOS(n))).toEqual([true, true, false, false]);
  });

  it('limits focus zoom on iOS and leaves Android pinch zoom alone', () => {
    const content = 'width=device-width, initial-scale=1.0';
    document.head.innerHTML = `<meta name="viewport" content="${content}">`;
    const meta = document.querySelector('meta')!;
    vi.stubGlobal('navigator', android);
    preventIOSFocusZoom();
    expect(meta.content).toBe(content);
    vi.stubGlobal('navigator', iphone);
    preventIOSFocusZoom();
    preventIOSFocusZoom();
    expect(meta.content).toBe(`${content}, maximum-scale=1`);
  });

  it('builds sms links per platform', () => {
    expect(smsHref('+386 41 123-456', 'a & b\nč', true)).toBe('sms:+38641123456&body=a%20%26%20b%0A%C4%8D');
    expect(smsHref('041 123 456', 'x', false)).toBe('sms:041123456?body=x');
  });
});
