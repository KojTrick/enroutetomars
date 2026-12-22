// Rocket descriptions and the photo library.
import { h, link, json } from './util.js';
const lib = { rockets: [], have: new Set() };
export const setRockets = (r, have) => { lib.rockets = r || []; lib.have = new Set(have || []); };
export const rocketFor = (name) => lib.rockets.find((r) => new RegExp(r.match, 'i').test(name || ''));
const file = (p, w) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.file)}${w ? `?width=${w}` : ''}`;
export function photo(p) {
  const src = lib.have.has(p.slug) ? `photos/${p.slug}.jpg` : file(p, 1280);
  return { html: `<a href="${h(file(p))}" target="_blank" rel="noopener"><img src="${h(src)}" alt="${h(p.cap)}" width="${p.w}" height="${p.h}" loading="lazy"></a>`, cap: `Earlier flight. ${h(p.cap)}.`, by: `${h(p.by)}, ${h(p.lic)}, ${p.w} × ${p.h} at full size` };
}
export function rocketPage(name) {
  const r = rocketFor(name); if (!r) return '';
  return `<p class="lede">${h(r.about)}</p><ul class="pairs" style="margin:14px 0 22px">${r.parts.map(([a, b]) => `<li><b>${h(a)}</b><span>${h(b)}</span></li>`).join('')}</ul>`;
}
export function rocketCards(company) {
  return lib.rockets.filter((r) => r.company === company).map((r) => `<div class="rocket"><h3>${h(r.name)}</h3><p>${h(r.about)}</p>
    ${r.photos.length ? `<div class="shots">${r.photos.map((p) => { const q = photo(p); return `<figure>${q.html}<figcaption>${h(p.cap)}. <span>Photo: ${q.by}</span></figcaption></figure>`; }).join('')}</div>` : ''}
    <div class="two"><ul class="pairs">${r.parts.map(([a, b]) => `<li style="display:block"><b>${h(a)}</b><br><span>${h(b)}</span></li>`).join('')}</ul><ul class="pairs">${r.specs.map(([a, b]) => `<li><b>${h(a)}</b><span>${h(b)}</span></li>`).join('')}</ul></div></div>`).join('');
}
// Freely licensed photos whose description names this exact mission.
const seen = new Map();
export async function commons(d) {
  const flight = /Starship Flight \d+/i.exec(d.mission)?.[0]; const name = (flight || d.mission).replace(/\s*\(.*?\)\s*/g, ' ').replace(/Starlink Group/i, 'Starlink').split(/,| and others?| & /)[0].trim();
  if (!flight && (name.length < 5 || /unknown|demo|maiden|^flight \d|test flight|satellites?$/i.test(name))) return [];
  if (seen.has(name)) return seen.get(name);
  const q = new URLSearchParams({ action: 'query', generator: 'search', gsrnamespace: 6, gsrlimit: 12, gsrsearch: `"${name}" (launch OR rocket OR booster) filetype:bitmap filew:>1500`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 960, iiextmetadatafilter: 'Artist|LicenseShortName', format: 'json', origin: '*' });
  const r = await json(`https://commons.wikimedia.org/w/api.php?${q}`); const text = (s) => new DOMParser().parseFromString(s || '', 'text/html').body.textContent.trim();
  const out = Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index).map((p) => ({ i: p.imageinfo?.[0], title: p.title.replace(/^File:|\.\w+$/g, '') })).filter((p) => p.i && p.i.mime === 'image/jpeg').slice(0, 8)
    .map(({ i, title }) => ({ title, full: i.url, thumb: i.thumburl, by: text(i.extmetadata?.Artist?.value) || 'Unknown', lic: text(i.extmetadata?.LicenseShortName?.value) || 'See source' }));
  seen.set(name, out); return out;
}
