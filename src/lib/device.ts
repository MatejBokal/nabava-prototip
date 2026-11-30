type Nav = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>;

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac, but with a touch screen). */
export function isIOS(nav: Nav = navigator): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

/**
 * Stops iOS from zooming in when a field with small text gets focus. iOS still
 * allows pinch zoom with maximum-scale=1; Android would not, so only iOS gets it.
 */
export function preventIOSFocusZoom() {
  if (!isIOS()) return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta && !meta.content.includes('maximum-scale')) meta.content += ', maximum-scale=1';
}

/** iOS separates the body with "&", everything else with "?". */
export function smsHref(phone: string, body: string, ios = isIOS()): string {
  return `sms:${phone.replace(/[^\d+]/g, '')}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
}
