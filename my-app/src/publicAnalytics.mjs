import { routes } from './services.mjs';
export function publicPath(path) {
  const clean = path === '/' ? path : path.replace(/\/$/, '');
  return clean === '/home' ? '/' : Object.hasOwn(routes, clean) ? clean : null;
}
export function beforeSendPublic(event) {
  if (event.type !== 'pageview') return null;
  try {
    const url = new URL(event.url);
    if (!publicPath(url.pathname)) return null;
    url.search = '';
    url.hash = '';
    return { ...event, url: url.toString() };
  } catch {
    return null;
  }
}
function channel() {
  const medium = new URLSearchParams(location.search).get('utm_medium')?.toLowerCase();
  if (['cpc', 'ppc', 'paid', 'paid_social'].includes(medium)) return 'Paid';
  if (medium === 'email') return 'Email';
  if (!document.referrer) return 'Unknown';
  const host = new URL(document.referrer).hostname;
  if (host === location.hostname) return 'Unknown';
  if (/(^|\.)google\.com$/.test(host)) return 'Google';
  if (/(^|\.)bing\.com$/.test(host)) return 'Bing';
  if (/(^|\.)(instagram|facebook|tiktok)\.com$/.test(host)) return 'Social';
  return 'Other';
}
let source;
export function track(action, placement = 'page', path = window.location.pathname) {
  if (typeof __SHOP_PREVIEW__ !== 'undefined' && __SHOP_PREVIEW__) return;
  if (!['call', 'directions', 'form'].includes(action)) return;
  try {
    const page = publicPath(path);
    if (!page || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
    source ??= channel();
    const device = window.matchMedia('(max-width: 767px)').matches ? 'Mobile' : 'Desktop';
    void fetch('/api/analytics/action', {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: crypto.randomUUID(), action, page, placement, device, source }),
    }).catch(() => {});
  } catch {
    /* A tracking failure must never interfere with a call or a form. */
  }
}
export function trackLink(event) {
  const link = event.target.closest?.('a[href]');
  if (!link) return;
  const action =
    link.protocol === 'tel:' ? 'call' : link.hostname === 'maps.google.com' ? 'directions' : null;
  if (action)
    track(
      action,
      link.closest('[data-placement]')?.dataset.placement ||
        (link.closest('nav') ? 'header' : link.closest('footer') ? 'footer' : 'page'),
    );
}
