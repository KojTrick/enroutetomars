// Small helpers shared by the page scripts.
export const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const link = (u) => (/^https?:\/\//i.test(u || '') ? h(u) : '#');
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode or full */ } },
};
export const json = async (url, opt) => { const r = await fetch(url, opt); if (!r.ok) throw new Error(r.status); return r.json(); };
export const local = (name) => json(`data/${name}`, { cache: 'no-cache' }).catch(() => null);
export const money = (m) => (m == null ? null : m >= 1000 ? `$${(m / 1000).toFixed(m >= 10000 ? 0 : 1).replace(/\.0$/, '')}B` : `$${Math.round(m)}M`);
export const fmt = (o) => new Intl.DateTimeFormat('en-GB', o);
export const F = {
  day: fmt({ weekday: 'short', day: 'numeric', month: 'short' }), full: fmt({ day: 'numeric', month: 'short', year: 'numeric' }),
  time: fmt({ hour: '2-digit', minute: '2-digit' }), month: fmt({ month: 'long', year: 'numeric' }), tz: fmt({ timeZoneName: 'short', hour: '2-digit' }),
};
export const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60e3));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} hr ago` : F.full.format(new Date(iso));
};
export const nameOf = (c) => c.short || c.name;
export const COUNTRY = { US: 'United States', NZ: 'New Zealand', FR: 'France', DE: 'Germany', IT: 'Italy', NO: 'Norway', CA: 'Canada', JP: 'Japan', CN: 'China', IN: 'India' };

