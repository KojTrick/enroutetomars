import { LL2, SNAPI, slimLaunch, slimArticle, slimDetail, halfTravel, matchesCompany } from './shared.js';
import { h, link, store, json, local, money, fmt, F, ago, nameOf, COUNTRY } from './util.js';
import { flightPage, stopFlight, rocketCards, returnLine, posts } from './flight.js';
import { setRockets } from './rockets.js';

const main = document.getElementById('main');
const tip = document.getElementById('tip');
const NEWS_EVERY = 5 * 60e3;      // news check
const LAUNCHES_EVERY = 30 * 60e3; // Launch Library allows 15 free requests an hour per visitor

/* ---------- data ---------- */
const S = { companies: [], records: {}, recordsAt: null, year: null, history: [], upcoming: [], past: [], launchesAt: null, launchError: false, articles: [], newsAt: null, newsError: false, extra: {}, details: {}, detailsAt: null, top: [] };

async function loadLocal() {
  const [c, r, y, hist, l, n, d, rk, ph] = await Promise.all(['companies.json', 'records.json', 'year.json', 'history.json', 'launches.json', 'news.json', 'details.json', 'rockets.json', 'photos.json'].map(local));
  S.details = d?.items || {}; S.detailsAt = d?.updated; S.top = c?.top || []; setRockets(rk?.rockets, ph);
  S.companies = c?.companies || []; S.checked = c?.checked;
  S.records = r?.records || {}; S.recordsAt = r?.updated;
  S.year = y?.launches?.length ? y : null; S.history = hist || [];
  if (l?.launches?.length) { S.upcoming = l.launches; S.launchesAt = l.updated; }
  if (S.year) S.past = S.year.launches;
  if (n?.articles?.length) { S.articles = n.articles; S.newsAt = n.updated; }
}

async function refreshLaunches(force) {
  const cached = store.get('launches');
  if (cached && !force && Date.now() - new Date(cached.at) < LAUNCHES_EVERY) return useLaunches(cached);
  try {
    const [up, prev] = await Promise.all([json(`${LL2}/launches/upcoming/?mode=normal&limit=100`), json(`${LL2}/launches/previous/?mode=normal&limit=40`)]);
    const fresh = { at: new Date().toISOString(), up: up.results.map(slimLaunch), prev: prev.results.map(slimLaunch) };
    store.set('launches', fresh); S.launchError = false; useLaunches(fresh);
  } catch { S.launchError = true; if (cached) useLaunches(cached); }
}
function useLaunches(d) {
  if (S.launchesAt && d.at < S.launchesAt) return; // the published file is newer
  S.launchesAt = d.at; S.upcoming = d.up;
  const seen = new Set(d.prev.map((l) => l.id));
  S.past = [...d.prev, ...(S.year?.launches || []).filter((l) => !seen.has(l.id))];
}
const inFlight = (d) => { const t = (Date.now() - new Date(d.net)) / 1000; const end = Math.max(3600, d.timeline.at(-1)?.t || 0) + 7200; return t > -7200 && t < end; };
// Full record for one launch: the saved copy when it is recent enough, otherwise straight from Launch Library.
async function getDetail(id) {
  const kept = store.get('details') || {}; let best = S.details[id] ? { at: S.detailsAt, d: S.details[id] } : null;
  if (kept[id] && (!best || kept[id].at > best.at)) best = kept[id];
  const age = best ? Date.now() - new Date(best.at) : Infinity;
  const settled = best && best.d.outcome !== 'pending' && !inFlight(best.d);
  if (best && (settled ? age < 30 * 864e5 : inFlight(best.d) ? age < 10 * 60e3 : age < 4 * 36e5)) return { d: best.d };
  try {
    const d = slimDetail(await json(`${LL2}/launches/${encodeURIComponent(id)}/?mode=detailed`)); kept[id] = { at: new Date().toISOString(), d };
    store.set('details', Object.fromEntries(Object.entries(kept).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, 12))); return { d };
  } catch { return best ? { d: best.d, stale: true } : null; }
}
async function launchPage(id) {
  document.title = 'Launch: enroutetomars'; main.innerHTML = '<div class="wrap section"><p class="lede">Loading this flight…</p></div>';
  const got = await getDetail(id); if (route()[0] !== 'launch' || route()[1] !== id) return;
  if (!got) { main.innerHTML = '<div class="wrap section"><h1>This flight could not be loaded</h1><p class="lede">The launch database limits how often each visitor can ask. Try again in an hour, or go back to <a href="#/launches">all launches</a>.</p></div>'; return; }
  document.title = `${got.d.mission || got.d.name}: enroutetomars`; flightPage(main, got.d, got);
}

async function refreshNews() {
  try {
    const r = await json(`${SNAPI}/articles/?limit=200`);
    const got = r.results.map(slimArticle); const seen = new Set(got.map((a) => a.id));
    S.articles = [...got, ...S.articles.filter((a) => !seen.has(a.id))].sort((a, b) => b.at.localeCompare(a.at));
    S.newsAt = new Date().toISOString(); S.newsError = false;
  } catch { S.newsError = true; }
}

/* ---------- launches ---------- */
const PRECISE = ['SEC', 'MIN', 'HR'];
const EXACT_DAY = [...PRECISE, 'MOR', 'AFT', 'DAY'];
const allLaunches = () => { const m = new Map(); for (const l of [...S.past, ...S.upcoming]) m.set(l.id, l); return [...m.values()]; };
function when(l) {
  const d = new Date(l.net);
  if (!l.precision || PRECISE.includes(l.precision)) return [F.day.format(d) + (d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''), F.time.format(d)];
  if (EXACT_DAY.includes(l.precision)) return [F.day.format(d), 'Time not set'];
  if (l.precision === 'W') return [`Week of ${F.day.format(d)}`, 'Date not set'];
  if (/^(Q\d|H\d)$/.test(l.precision)) return [`${l.precision} ${d.getUTCFullYear()}`, 'Date not set'];
  if (/Y|DEC/.test(l.precision)) return [String(d.getUTCFullYear()), 'Date not set'];
  return [F.month.format(d), 'Date not set'];
}
const stateClass = (l) => (l.outcome !== 'pending' ? l.outcome : l.statusAbbrev === 'Go' ? 'go' : '');
const stateText = (l) => (l.statusAbbrev === 'Deployed' ? 'Payload delivered' : {  success: 'Success', failure: 'Failure', partial: 'Partial failure' }[l.outcome] || ({ Go: 'Confirmed', TBC: 'Unconfirmed', TBD: 'Provisional', Hold: 'On hold', 'In Flight': 'In flight' }[l.statusAbbrev] || l.status || 'Planned'));
const rocketOf = (l) => l.rocket || (l.name || '').split(' | ')[0];
const missionOf = (l) => l.mission || (l.name || '').split(' | ')[1] || '';

const LV = { tab: 'upcoming', country: '', provider: '', shown: 25 };
function launchesPage() {
  document.title = 'Rocket launches: enroutetomars';
  const now = Date.now(); const all = allLaunches();
  const next = all.filter((l) => l.outcome === 'pending' && PRECISE.includes(l.precision) && new Date(l.net) > now).sort((a, b) => a.net.localeCompare(b.net))[0];
  main.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="next">
      <div><h1>${next ? `<a href="#/launch/${h(next.id)}">${h(next.name.replace(' | ', ', '))}</a>` : 'Rocket launches worldwide'}</h1>
      <p>${next ? `Next up. ${h(next.provider)} from ${h(next.site)}, ${when(next).join(', ')} your time` : all.length ? 'No launch has a confirmed time right now.' : 'Loading the schedule…'}</p></div>
      <div class="count" id="count" aria-live="off"></div>
    </div>
    <div class="rail" id="rail"></div>
    <div class="key"><span><i></i>Time set</span><span><i class="k-loose"></i>Day set, time open</span><span><i class="k-good"></i>Success</span><span><i class="k-bad"></i>Failure</span></div>
  </div></div>
  <div class="wrap section">${flyingNow()}<h2>All launches</h2>
    <div class="bar"><div class="seg" role="group" aria-label="Which launches">
      <button data-tab="upcoming" aria-pressed="${LV.tab === 'upcoming'}">Upcoming</button><button data-tab="past" aria-pressed="${LV.tab === 'past'}">Past</button></div>
      <label>Country <select id="f-country"></select></label><label>Operator <select id="f-provider"></select></label>
      <span class="fresh">${S.launchesAt ? `Schedule updated ${ago(S.launchesAt)}` : ''}</span></div>
    <div id="rows"></div></div>`;
  drawRail(all); drawRows(); startCount(next);
  main.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { Object.assign(LV, { tab: b.dataset.tab, shown: 25, country: '', provider: '' }); main.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', x === b)); drawRows(); }));
}
// Flights still in progress: something is in the air, or a return is still to come.
function flyingNow() {
  const list = Object.values(S.details).filter((d) => { const t = (Date.now() - new Date(d.net)) / 1000; return t > 0 && t < (d.timeline.at(-1)?.t || 0) + 900 && d.outcome !== 'failure'; });
  return list.map(flyingCard).join('');
}
function drawRows() {
  const now = Date.now();
  let list = LV.tab === 'upcoming'
    ? allLaunches().filter((l) => l.outcome === 'pending' && new Date(l.net) > now - 864e5).sort((a, b) => a.net.localeCompare(b.net))
    : allLaunches().filter((l) => l.outcome !== 'pending').sort((a, b) => b.net.localeCompare(a.net));
  const fill = (id, key, label) => {
    const el = document.getElementById(id); const m = new Map(list.filter((l) => l[key]).map((l) => [l[key], l[label]]));
    el.innerHTML = `<option value="">All</option>` + [...m].sort((a, b) => a[1].localeCompare(b[1])).map(([v, t]) => `<option value="${h(v)}" ${LV[id.slice(2)] === v ? 'selected' : ''}>${h(t)}</option>`).join('');
    el.onchange = () => { LV[id.slice(2)] = el.value; LV.shown = 25; drawRows(); };
  };
  fill('f-country', 'country', 'countryName'); fill('f-provider', 'provider', 'provider');
  list = list.filter((l) => (!LV.country || l.country === LV.country) && (!LV.provider || l.provider === LV.provider));
  const rows = document.getElementById('rows');
  if (!list.length) {
    rows.innerHTML = `<div class="empty"><p>${LV.country || LV.provider ? 'No launches match these filters. Set Country or Operator back to All.' : S.launchError ? 'The launch schedule could not be reached. It limits how often each visitor can ask, so try again in an hour.' : 'Loading launches…'}</p></div>`; return;
  }
  rows.innerHTML = `<div class="list">${list.slice(0, LV.shown).map((l) => {
    const [d, t] = when(l);
    return `<div class="row" id="l-${h(l.id)}"><div class="when">${h(d)}<span>${h(t)}</span></div>
      <div><h3><a href="#/launch/${h(l.id)}">${h(missionOf(l) || rocketOf(l))}</a></h3><span class="sub">${h(rocketOf(l))}, ${h(l.provider)}</span></div>
      <div class="sub">${h(l.site)}</div><div class="state ${stateClass(l)}">${h(stateText(l))}</div>
      <a class="see" href="#/launch/${h(l.id)}">${l.outcome === 'pending' ? 'Video, tracker and photos' : 'Replay, photos and results'}</a></div>`;
  }).join('')}</div>${list.length > LV.shown ? `<button class="quiet more" id="more">Show more launches</button>` : ''}`;
  const more = document.getElementById('more'); if (more) more.onclick = () => { LV.shown += 25; drawRows(); };
}
function drawRail(all) {
  const rail = document.getElementById('rail'); const W = rail.clientWidth; const small = W < 700; const DAY = 864e5;
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const start = +midnight - (small ? 1 : 2) * DAY; const days = small ? 5 : 10; const x = (t) => ((t - start) / (days * DAY)) * W;
  const items = all.filter((l) => EXACT_DAY.includes(l.precision || 'MIN')).map((l) => ({ l, t: +new Date(l.net) })).filter((i) => x(i.t) > 12 && x(i.t) < W - 12).sort((a, b) => a.t - b.t);
  const lanes = [];
  for (const i of items) { i.x = x(i.t); let n = lanes.findIndex((end) => i.x - end >= 30); if (n < 0) n = lanes.length; lanes[n] = i.x; i.lane = n; }
  rail.style.height = `${54 + Math.max(2, lanes.length) * 32}px`;
  let out = '';
  for (let d = 0; d < days; d++) { const t = new Date(start + d * DAY); out += `<span class="tick" style="left:${x(+t)}px">${d === (small ? 1 : 2) ? 'Today' : fmt({ weekday: 'short', day: 'numeric' }).format(t)}</span>`; }
  out += `<span class="now" style="left:${x(Date.now())}px"></span>`;
  for (const i of items) {
    const [d, t] = when(i.l);
    out += `<button class="mark ${i.l.outcome !== 'pending' ? i.l.outcome : PRECISE.includes(i.l.precision) ? '' : 'loose'}" style="left:${i.x}px;top:${40 + i.lane * 32}px" data-id="${h(i.l.id)}" data-tip="${h(i.l.name)}" data-tip2="${h(`${d}, ${t}. ${stateText(i.l)}`)}" aria-label="${h(`${i.l.name}, ${d}, ${t}, ${stateText(i.l)}`)}"><i></i></button>`;
  }
  rail.innerHTML = out;
  rail.onclick = (e) => { const b = e.target.closest('.mark'); if (b) location.hash = `#/launch/${b.dataset.id}`; };
}
let ticker;
function startCount(l) {
  clearInterval(ticker); const el = document.getElementById('count'); if (!l || !el) return;
  const draw = () => {
    const s = Math.floor((new Date(l.net) - Date.now()) / 1000);
    if (s < 0) { clearInterval(ticker); el.textContent = 'Liftoff'; return; }
    const p = (n) => String(n).padStart(2, '0'); const d = Math.floor(s / 86400);
    el.innerHTML = `${d ? `${d}<small>d</small>` : ''}${p(Math.floor(s / 3600) % 24)}<small>h</small>${p(Math.floor(s / 60) % 60)}<small>m</small>${p(s % 60)}<small style="margin-right:0">s</small>`;
  };
  draw(); ticker = setInterval(draw, 1000);
}

/* ---------- news ---------- */
const story = (a, tag) => `<article class="story"><h3><a href="${link(a.url)}" target="_blank" rel="noopener">${h(a.title)}</a></h3><p>${h(a.summary)}</p><span class="sub">${tag || ''}${h(a.site)}, ${ago(a.at)}</span></article>`;
const newsStatus = () => `<span class="fresh">${S.newsError ? 'Could not reach the news feed. Showing saved stories; retrying every 5 minutes.' : S.newsAt ? `Updated ${ago(S.newsAt)}. Checks for new stories every 5 minutes.` : 'Loading stories…'}</span>`;
let half = 20;
function spaceNews() {
  document.title = 'Space news: enroutetomars';
  const { mixed, more, pairs } = halfTravel(S.articles, half);
  main.innerHTML = `<div class="wrap section"><h1>Space news</h1>
    <p class="lede">Half of these stories are always about space travel: launches, crews, spacecraft and missions to the Moon or Mars. The other half covers everything else in space.</p>
    ${pairs ? `<div class="half"><span>${pairs} space travel</span><span>${pairs} other space news</span></div>` : ''}
    <div class="bar">${newsStatus()}</div>
    ${mixed.length ? `<div class="news">${mixed.map((a) => story(a, a.travel ? '<b class="tag">Space travel.</b> ' : '<b class="tag o">Other space.</b> ')).join('')}</div>` : `<div class="empty"><p>${S.newsError ? 'No saved stories yet. Reload the page to try again.' : 'Loading stories…'}</p></div>`}
    ${more ? '<button class="quiet more" id="more">Show more stories</button>' : ''}</div>`;
  const b = document.getElementById('more'); if (b) b.onclick = () => { half += 20; spaceNews(); };
}
const CN = { id: '', shown: 24 };
function companyNews() {
  document.title = 'Rocket company news: enroutetomars';
  const chosen = S.companies.find((c) => c.id === CN.id);
  const pool = [...S.articles, ...(S.extra[CN.id] || [])]; const seen = new Set();
  const list = pool.filter((a) => !seen.has(a.id) && seen.add(a.id)).map((a) => ({ a, who: S.companies.filter((c) => matchesCompany(a, c)) }))
    .filter((i) => (chosen ? i.who.includes(chosen) : i.who.length)).sort((p, q) => q.a.at.localeCompare(p.a.at));
  main.innerHTML = `<div class="wrap section"><h1>Company news</h1>
    <p class="lede">The latest stories that mention a rocket company tracked here.</p>
    <div class="bar"><label>Company <select id="who"><option value="">All companies</option>${S.companies.map((c) => `<option value="${c.id}" ${c.id === CN.id ? 'selected' : ''}>${h(c.name)}</option>`).join('')}</select></label>${newsStatus()}</div>
    ${list.length ? `<div class="news">${list.slice(0, CN.shown).map((i) => story(i.a, `<b class="tag">${h(i.who.slice(0, 3).map(nameOf).join(', '))}.</b> `)).join('')}</div>` : `<div class="empty"><p>${chosen ? `No recent stories mention ${h(chosen.name)}.` : S.newsError ? 'No saved stories yet. Reload the page to try again.' : 'Loading stories…'}</p></div>`}
    ${list.length > CN.shown ? '<button class="quiet more" id="more">Show more stories</button>' : ''}</div>`;
  document.getElementById('who').onchange = (e) => { CN.id = e.target.value; CN.shown = 24; companyNews(); if (CN.id) olderNews(CN.id); };
  const b = document.getElementById('more'); if (b) b.onclick = () => { CN.shown += 24; companyNews(); };
}
async function olderNews(id) { // smaller companies are rarely in the latest 200 stories
  if (S.extra[id]) return; const c = S.companies.find((q) => q.id === id);
  try { S.extra[id] = (await json(`${SNAPI}/articles/?limit=40&search=${encodeURIComponent(c.kw[0])}`)).results.map(slimArticle); if (CN.id === id && route()[0] === 'company-news') companyNews(); } catch { /* the main feed still shows */ }
}

/* ---------- compare ---------- */
const CV = { sort: 'flights', off: new Set(store.get('hidden') || []) };
const rec = (c) => S.records[c.id]; const flown = (c) => (rec(c) ? rec(c).success + rec(c).failure : null);
const rate = (c) => (flown(c) ? (100 * rec(c).success) / flown(c) : null);
const SOURCES = [['private', 'Private investors'], ['public', 'Stock market'], ['founder', 'Founder or owner'], ['parent', 'Parent group'], ['government', 'Government funding'], ['contracts', 'Launch and defense contracts'], ['debt', 'Bonds and loans']];
const STEPS = [['space', 'Reached space'], ['orbit', 'Reached orbit'], ['deep', 'Launched beyond Earth orbit'], ['landing', 'Recovered an orbital booster'], ['reuse', 'Reflew an orbital booster'], ['crew', 'Flew people']];
const pct = (v) => (v == null ? '' : `${v === 100 ? 100 : v.toFixed(1).replace(/\.0$/, '')}%`);

function comparePage() {
  document.title = 'Compare rocket companies: enroutetomars';
  main.innerHTML = `<div class="wrap section"><h1>How the rocket companies compare</h1>
    <p class="lede">Every launch these companies have flown, the money behind them, and how far each has got.</p>
    <div class="bar"><label>Order by <select id="sort">${[['flights', 'Total flights'], ['rate', 'Success rate'], ['raised', 'Money raised'], ['founded', 'Oldest first'], ['name', 'Name']].map(([v, t]) => `<option value="${v}" ${v === CV.sort ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <button class="quiet" id="all">Show all</button><span class="fresh">Flight records updated ${S.recordsAt ? F.full.format(new Date(S.recordsAt)) : 'when the site is published'}. Money checked ${S.checked ? F.full.format(new Date(S.checked)) : ''}.</span></div>
    <div class="chips" role="group" aria-label="Companies shown">${S.companies.map((c) => `<button class="chip" data-c="${c.id}" aria-pressed="${!CV.off.has(c.id)}">${h(nameOf(c))}</button>`).join('')}</div>
    <div id="panels"></div></div>`;
  document.getElementById('sort').onchange = (e) => { CV.sort = e.target.value; drawPanels(); };
  document.getElementById('all').onclick = () => { CV.off.clear(); store.set('hidden', []); comparePage(); };
  main.querySelectorAll('.chip').forEach((b) => (b.onclick = () => { const id = b.dataset.c; CV.off.has(id) ? CV.off.delete(id) : CV.off.add(id); b.setAttribute('aria-pressed', !CV.off.has(id)); store.set('hidden', [...CV.off]); drawPanels(); }));
  drawPanels();
}
function drawPanels() {
  const key = { flights: (c) => -(flown(c) ?? -1), rate: (c) => -(rate(c) ?? -1), raised: (c) => -(c.raised.usd ?? -1), founded: (c) => c.founded, name: () => 0 }[CV.sort];
  const list = S.companies.filter((c) => !CV.off.has(c.id)).sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
  const el = document.getElementById('panels');
  if (!list.length) { el.innerHTML = '<div class="empty"><p>No companies selected. Choose one above, or press Show all.</p></div>'; return; }
  const top = Math.max(1, ...list.map((c) => flown(c) || 0));
  const name = (c) => `<a class="nm" href="#/profiles/${c.id}">${h(nameOf(c))}</a>`;
  const totals = list.reduce((t, c) => { const r = rec(c); if (r) { t.s += r.success; t.f += r.failure; } return t; }, { s: 0, f: 0 });

  const flightsPanel = `<section class="panel"><h2>Successes and failures</h2>
    <p>${totals.s + totals.f ? `${totals.s.toLocaleString()} successes and ${totals.f.toLocaleString()} failures across these companies.` : 'Records appear after the first data update.'} Partial failures count as failures. Test flights and suborbital flights are included.</p>
    <div class="duo"><div class="chart"><h3>Share of flights that succeeded</h3><div style="margin-top:10px">${list.map((c) => {
    const r = rec(c); const n = flown(c);
    return `<div class="cr">${name(c)}${n ? `<div class="track" tabindex="0" data-tip="${h(c.name)}" data-tip2="${r.success} succeeded, ${r.failure} failed">${r.success ? `<b class="g" style="flex:${r.success}"></b>` : ''}${r.failure ? `<b class="b" style="flex:${r.failure}"></b>` : ''}</div><span class="vl">${pct(rate(c))}</span>` : `<span class="nope">${r ? 'Not flown yet' : 'Waiting for data'}</span><span></span>`}</div>`;
  }).join('')}</div><div class="legend"><span><i class="g"></i>Success</span><span><i class="b"></i>Failure</span></div></div>
    <div class="chart"><h3>Total flights</h3><div style="margin-top:10px">${list.map((c) => { const n = flown(c); return `<div class="cr">${name(c)}<div class="track" ${n ? `tabindex="0" data-tip="${h(c.name)}" data-tip2="${n} flights${rec(c).pending ? `, ${rec(c).pending} more planned` : ""}"` : ''}>${n ? `<b class="n" style="width:${(100 * n) / top}%"></b>` : ''}</div><span class="vl">${n ?? ''}</span></div>`; }).join('')}</div></div></div>
    ${list.filter((c) => c.recordNote).map((c) => `<p class="sub" style="margin-top:14px">${h(c.name)}: ${h(c.recordNote)}</p>`).join('')}</section>`;

  const lo = Math.log10(100), hi = Math.log10(100000); const X = (v) => (100 * (Math.log10(v) - lo)) / (hi - lo);
  const steps = [100, 1000, 10000, 100000];
  const near = (c) => c.raised.usd && c.spent.usd && Math.abs(X(c.raised.usd) - X(c.spent.usd)) < 2; // keep equal figures both visible
  const dot = (c, k) => { const v = c[k]; return v.usd ? `<button type="button" class="${k === 'raised' ? 'r' : 's'} ${near(c) ? (k === 'raised' ? 'up' : 'dn') : ''} ${v.conf === 'estimate' ? 'est' : ''}" style="left:${X(v.usd)}%" data-tip="${h(`${nameOf(c)}: ${money(v.usd)} ${k === 'raised' ? 'raised' : 'spent'}`)}" data-tip2="${h((v.kind ? `${v.kind}. ` : '') + v.note)}" aria-label="${h(`${c.name} ${k} ${money(v.usd)}. ${v.note}`)}"><i></i></button>` : ''; };
  const moneyPanel = `<section class="panel money"><h2>Money raised and money spent</h2>
    <p>Each gridline is ten times the one before. Companies publish different things, so “spent” is the closest public figure for each one: program cost, or losses to date. The table below says which.</p>
    <div class="chart">${list.map((c) => { const a = c.raised.usd, b = c.spent.usd; return `<div class="cr">${name(c)}<div class="dots">${steps.slice(1).map((s) => `<u style="left:${X(s)}%"></u>`).join('')}${a && b ? `<span class="join" style="left:${X(Math.min(a, b))}%;width:${Math.abs(X(a) - X(b))}%"></span>` : ''}${dot(c, 'spent')}${dot(c, 'raised')}</div><span class="vl">${[money(a), money(b)].map((m) => m || '–').join(' / ')}</span></div>`; }).join('')}
    <div class="cr"><span></span><div class="axis">${steps.map((s) => `<span style="left:${X(s)}%">${money(s)}</span>`).join('')}</div><span class="vl">raised / spent</span></div></div>
    <div class="legend"><span><i class="dot n"></i>Raised</span><span><i style="background:var(--s2)"></i>Spent</span><span><i class="dot hollow"></i>Hollow: estimate from press or databases</span><span>– not published</span></div>
    <details open><summary>What each figure covers</summary><div class="scroll"><table><thead><tr><th>Company</th><th>Raised</th><th>What it covers</th><th>Spent</th><th>What it covers</th></tr></thead><tbody>${list.map((c) => `<tr><th>${h(nameOf(c))}</th><td>${money(c.raised.usd) || 'Not published'}</td><td>${h(c.raised.note)}</td><td>${money(c.spent.usd) || 'Not published'}</td><td>${h(c.spent.note)}</td></tr>`).join('')}</tbody></table></div></details></section>`;

  const matrix = (cols, cell) => `<div class="scroll"><table class="grid"><thead><tr><th>Company</th>${cols.map(([, t]) => `<th>${h(t)}</th>`).join('')}</tr></thead><tbody>${list.map((c) => `<tr><th>${h(nameOf(c))}</th>${cols.map(([k]) => `<td>${cell(c, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const pip = (t) => `<span class="pip" role="img" aria-label="Yes" ${t ? `data-tip="${h(t)}"` : ''}></span>`; const none = '<span class="dash" aria-label="No">–</span>';
  const fundPanel = `<section class="panel"><h2>Where the money comes from</h2><p>Main sources for each company.</p>${matrix(SOURCES, (c, k) => (c.funding[k] ? pip() : none))}</section>`;
  const stepPanel = `<section class="panel"><h2>Progress so far</h2><p>The year each company first did it with its own rocket.</p>${matrix(STEPS, (c, k) => (c.milestones[k] ? `<span class="yr">${c.milestones[k]}</span>` : none))}${list.filter((c) => c.milestoneNote).map((c) => `<p class="sub" style="margin-top:12px">${h(nameOf(c))}: ${h(c.milestoneNote)}</p>`).join('')}</section>`;
  const used = [...new Set(list.flatMap((c) => Object.keys(c.countries)))].map((k) => [k, COUNTRY[k] || k]).sort((a, b) => list.filter((c) => c.countries[b[0]]).length - list.filter((c) => c.countries[a[0]]).length || a[1].localeCompare(b[1]));
  const landPanel = `<section class="panel"><h2>Countries they operate in</h2><p>Offices, factories and launch sites. Point at a dot to see what is there.</p>${matrix(used, (c, k) => (c.countries[k] ? pip(c.countries[k]) : none))}</section>`;
  el.innerHTML = flightsPanel + moneyPanel + fundPanel + stepPanel + landPanel + yearPanel() + historyPanel(list);
}
function yearPanel() {
  if (!S.year) return `<section class="panel"><h2>Launches this year</h2><p>This chart fills in after the site’s first data update on GitHub.</p></section>`;
  const m = new Map(); let done = 0, bad = 0;
  for (const l of S.year.launches) { if (l.outcome === 'pending') continue; const r = m.get(l.provider) || { s: 0, f: 0 }; l.outcome === 'success' ? r.s++ : (r.f++, bad++); done++; m.set(l.provider, r); }
  const rows = [...m].sort((a, b) => b[1].s + b[1].f - a[1].s - a[1].f); const shown = rows.slice(0, 15); const top = shown[0][1].s + shown[0][1].f; const rest = rows.slice(15);
  return `<section class="panel"><h2>Launches worldwide in ${S.year.year}</h2><p>${done} launches so far, ${bad} of them failures. Government operators are included here.</p><div class="chart">${shown.map(([n, r]) => `<div class="cr"><span class="nm">${h(n)}</span><div class="track" tabindex="0" data-tip="${h(n)}" data-tip2="${r.s} succeeded, ${r.f} failed"><b class="g" style="width:${(100 * r.s) / top}%"></b>${r.f ? `<b class="b" style="width:${(100 * r.f) / top}%"></b>` : ''}</div><span class="vl">${r.s + r.f}${r.f ? ` (${r.f} failed)` : ''}</span></div>`).join('')}</div>
    <div class="legend"><span><i class="g"></i>Success</span><span><i class="b"></i>Failure</span>${rest.length ? `<span>${rest.length} other operators flew ${rest.reduce((t, [, r]) => t + r.s + r.f, 0)}</span>` : ''}</div></section>`;
}
let histId = 'spacex';
function historyPanel(list) {
  const c = list.find((q) => q.id === histId) || list[0]; const pts = S.history.filter((e) => e.records[c.id]).map((e) => ({ d: e.date, s: e.records[c.id][0], f: e.records[c.id][1] }));
  const pick = `<div class="bar"><label>Company <select id="hist">${list.map((q) => `<option value="${q.id}" ${q === c ? 'selected' : ''}>${h(nameOf(q))}</option>`).join('')}</select></label></div>`;
  queueMicrotask(() => { const el = document.getElementById('hist'); if (el) el.onchange = () => { histId = el.value; drawPanels(); document.getElementById('hist').focus(); }; });
  let body;
  if (pts.length < 2) body = `<p>${pts.length ? `Recording began on ${F.full.format(new Date(pts[0].d))} with ${pts[0].s} successes and ${pts[0].f} failures. A line appears here once the record changes.` : 'Recording begins with the first data update.'}</p>`;
  else {
    const W = 900, H = 230, L = 46, B = 30; const t0 = +new Date(pts[0].d), t1 = +new Date(pts.at(-1).d); const min = pts[0].s, max = pts.at(-1).s; const span = Math.max(1, max - min);
    const x = (p) => L + ((+new Date(p.d) - t0) / Math.max(1, t1 - t0)) * (W - L - 60), y = (v) => H - B - ((v - min) / span) * (H - B - 24);
    body = `<div class="scroll"><svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:520px" role="img" aria-label="Successful flights by ${h(c.name)} from ${pts[0].d} to ${pts.at(-1).d}: ${min} to ${max}">
      <line x1="${L}" x2="${W - 60}" y1="${H - B}" y2="${H - B}" stroke="var(--line)"/><text x="0" y="${y(min) + 5}">${min}</text>${max > min ? `<text x="0" y="${y(max) + 5}">${max}</text>` : ''}
      <path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.s).toFixed(1)}`).join('')}" fill="none" stroke="var(--s1)" stroke-width="2"/>
      ${pts.map((p) => `<circle cx="${x(p)}" cy="${y(p.s)}" r="12" fill="transparent" data-tip="${F.full.format(new Date(p.d))}" data-tip2="${p.s} successes, ${p.f} failures"/>`).join('')}
      <circle cx="${x(pts.at(-1))}" cy="${y(max)}" r="4.5" fill="var(--s1)"/><text x="${L}" y="${H - 8}">${F.full.format(new Date(t0))}</text><text x="${W - 60}" y="${H - 8}" text-anchor="end">${F.full.format(new Date(t1))}</text></svg></div>`;
  }
  return `<section class="panel"><h2>Successful flights over time</h2><p>The site adds a point each time a company’s record changes, and keeps every point.</p>${pick}${body}</section>`;
}

/* ---------- profiles ---------- */
function profilePage(id) {
  const c = S.companies.find((q) => q.id === id) || S.companies[0]; if (!c) return;
  document.title = `${c.name}: enroutetomars`; const r = rec(c); const n = flown(c);
  const rows = (o) => o.map(([a, b]) => `<li><b>${h(a)}</b><span>${h(b)}</span></li>`).join('');
  const stories = S.articles.filter((a) => matchesCompany(a, c)).slice(0, 4);
  main.innerHTML = `<div class="wrap pro"><label class="pick-m">Company <select id="pm">${S.companies.map((q) => `<option value="${q.id}" ${q === c ? 'selected' : ''}>${h(q.name)}</option>`).join('')}</select></label>
    <article><h1>${h(c.name)}</h1><p class="lede">${h(c.summary)}</p>
    <dl class="facts"><div><dt>Founded</dt><dd>${c.founded}<small>${h(c.hq)}</small></dd></div>
      <div><dt>Flight record</dt><dd>${n ? `${r.success} of ${n}` : r ? 'None yet' : '–'}<small>${n ? `succeeded, ${r.failure} failed` : 'No flights so far'}</small></dd></div>
      <div><dt>Raised</dt><dd>${money(c.raised.usd) || 'Not published'}<small>${c.raised.conf === 'estimate' ? 'Estimate' : c.raised.usd ? 'From published figures' : ''}</small></dd></div>
      <div><dt>Spent</dt><dd>${money(c.spent.usd) || 'Not published'}<small>${h(c.spent.kind || '')}</small></dd></div></dl>
    ${flightsOf(c)}
    ${rocketCards(c.id) ? `<section id="p-rockets"><h2>${c.id === 'spacex' ? 'The rockets, up close' : 'Rockets'}</h2><p class="lede">Select a photo to open it at full size.</p>${rocketCards(c.id)}</section>` : ''}
    <section id="p-story"><h2>From founding to today</h2><ul class="time">${c.history.map(([y, t]) => `<li><b>${y}</b><span>${h(t)}</span></li>`).join('')}</ul></section>
    <section><h2>Who runs it</h2><ul class="pairs">${rows(c.staff)}</ul><p class="sub" style="margin-top:8px">Checked ${F.full.format(new Date(S.checked))}</p></section>
    <section id="p-money"><h2>Money</h2><ul class="pairs">${rows([['Funded by', c.fundingText], ['Raised', c.raised.note], ['Spent', c.spent.note]])}</ul></section>
    <section class="two"><div><h2>Where it operates</h2><ul class="pairs">${Object.entries(c.countries).map(([k, v]) => `<li style="grid-template-columns:130px 1fr"><b>${h(COUNTRY[k] || k)}</b><span>${h(v)}</span></li>`).join('')}</ul></div>
      <div><h2>Rockets and ownership</h2><ul class="pairs">${c.rockets.map((q) => `<li style="display:block"><b>${h(q)}</b></li>`).join('')}<li style="display:block"><span>${h(c.type)}</span></li></ul></div></section>
    ${stories.length ? `<section id="p-news"><h2>Latest news</h2><div class="news">${stories.map((a) => story(a)).join('')}</div></section>` : ''}
    <section class="src"><h2>Sources</h2>${c.sources.map((q) => `<a href="${link(q.u)}" target="_blank" rel="noopener">${h(q.t)}</a>`).join('')}</section></article></div>`;
  document.getElementById('pm').onchange = (e) => { location.hash = `#/profiles/${e.target.value}`; };
}

// Recent and coming flights for one company, with where each booster ended up.
function flightsOf(c) {
  const mine = Object.values(S.details).filter((d) => d.providerId === c.ll).sort((a, b) => b.net.localeCompare(a.net)); const now = Date.now();
  const done = mine.filter((d) => new Date(d.net) < now && d.outcome !== 'pending').slice(0, 12); const next = allLaunches().filter((l) => l.providerId === c.ll && l.outcome === 'pending' && new Date(l.net) > now).sort((a, b) => a.net.localeCompare(b.net)).slice(0, 5);
  const r = S.records[c.id]; const air = done.find((d) => (now - new Date(d.net)) / 1000 < (d.timeline.at(-1)?.t || 0) + 900 && d.timeline.length);
  const x = c.x ? `<a class="stream" href="https://x.com/${h(c.x)}" target="_blank" rel="noopener"><b>${h(nameOf(c))} on X</b><span>Live broadcasts and the newest posts, on X.</span></a>` : '';
  const live = mine.flatMap((d) => d.videos.filter((v) => /^https:\/\/x\.com\/i\/broadcasts/.test(v.url) && !v.end).map((v) => ({ v, d }))).slice(0, 1);
  const says = [...new Map(mine.flatMap((d) => d.updates.filter((u) => new RegExp(`^https://(x|twitter)\\.com/${c.x || '-'}/status/`, 'i').test(u.url)).map((u) => [u.url, u]))).values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  if (!done.length && !next.length && !x) return '';
  return `<section id="p-flights"><h2>Flights</h2>${air ? flyingCard(air) : ''}
    ${done.length ? `<h3 style="margin-top:14px">Latest flights${r?.landings ? ` and where the boosters landed` : ''}</h3>${r?.landings ? `<p class="sub">${r.landings} successful booster landings from ${r.landingAttempts} attempts so far.</p>` : ''}<div class="scroll"><table class="fl"><thead><tr><th>Date</th><th>Flight</th><th>Result</th><th>Booster</th><th>Return</th></tr></thead><tbody>${done.map((d) => { const b = d.boosters; const ship = d.ships.find((s) => s.reusableStage && s.landing?.attempt); return `<tr><td>${h(F.day.format(new Date(d.net)))}</td><td><a href="#/launch/${h(d.id)}">${h(d.mission || d.name)}</a><span class="sub">${h(d.rocket)}</span></td><td><span class="state ${d.outcome}">${h(stateText(d))}</span></td><td>${b.map((q) => `${h(q.serial || '–')}${q.flight ? `, flight ${q.flight}` : ''}`).join('<br>') || '–'}</td><td>${b.map((q) => h(returnLine(q.landing))).join('<br>') || 'Not recovered'}${ship ? `<br>Ship: ${h(returnLine(ship.landing, 'Ship').toLowerCase())}` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
    ${next.length ? `<h3 style="margin-top:22px">Coming up</h3><ul class="pairs">${next.map((l) => `<li><b>${h(when(l).join(', '))}</b><span><a href="#/launch/${h(l.id)}">${h(missionOf(l) || l.name)}</a>, ${h(rocketOf(l))}</span></li>`).join('')}</ul>` : ''}</section>
    ${x ? `<section id="p-x"><h2>${h(nameOf(c))} on X</h2>${live.map(({ v, d }) => `<a class="stream" href="${link(v.url)}" target="_blank" rel="noopener"><b>${v.live ? '<i class="on"></i>Live: ' : ''}${h(d.mission)}</b><span>Official broadcast. It opens on X, which does not allow its broadcasts to play on other sites.</span></a>`).join('')}${x}${says.length ? `<ul class="pairs" style="margin-top:14px">${posts(says)}</ul>` : ''}</section>` : ''}`;
}
const flyingCard = (d) => { const b = d.boosters[0]; const s = d.ships.find((q) => q.reusableStage && q.landing?.attempt); const back = new Date(+new Date(d.net) + (d.timeline.at(-1)?.t || 0) * 1000);
  return `<a class="flying" href="#/launch/${h(d.id)}"><b>In flight: ${h(d.mission)}</b><span>${b ? `${h(b.serial)}: ${h(returnLine(b.landing))}. ` : ''}${s ? `${h(s.serial)}: ${s.landing.success == null ? `due back at the tower around ${F.time.format(back)} your time` : h(returnLine(s.landing, 'Ship'))}. ` : ''}Open the tracker</span></a>`; };

function drawSide() {
  const [page, id] = route(); const el = document.getElementById('side'); const here = page === 'profiles' ? id || S.companies[0]?.id : ''; const now = Date.now(); const soon = allLaunches().filter((l) => l.outcome === 'pending' && new Date(l.net) > now).sort((a, b) => a.net.localeCompare(b.net));
  el.innerHTML = `<h2>Top companies</h2><ul>${S.top.map((k) => S.companies.find((c) => c.id === k)).filter(Boolean).map((c) => { const r = S.records[c.id]; const nx = soon.find((l) => l.providerId === c.ll);
    return `<li><a href="#/profiles/${c.id}" ${here === c.id ? 'aria-current="page"' : ''}><b>${h(nameOf(c))}</b><span>${r ? `${(r.success + r.failure).toLocaleString('en-GB')} flights` : ''}${nx ? `<br>Next: ${h(when(nx)[0])}` : ''}</span></a>${here === c.id ? `<ul class="jump">${[['p-flights', 'Flights'], ['p-x', 'On X'], ['p-rockets', 'Rockets'], ['p-story', 'History and staff'], ['p-money', 'Money'], ['p-news', 'News']].filter(([k]) => document.getElementById(k)).map(([k, t]) => `<li><button type="button" data-jump="${k}">${t}</button></li>`).join('')}</ul>` : ''}</li>`; }).join('')}</ul><a class="allc" href="#/compare">Compare all ${S.companies.length}</a>`;
}
document.getElementById('side').addEventListener('click', (e) => { const b = e.target.closest('[data-jump]'); if (b) document.getElementById(b.dataset.jump)?.scrollIntoView({ block: 'start' }); });

/* ---------- shell ---------- */
const route = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return [p[0] || 'launches', p[1]]; };
function render() {
  const [page, id] = route(); clearInterval(ticker); stopFlight(); hideTip();
  document.querySelectorAll('#tabs a').forEach((a) => (a.getAttribute('href') === `#/${page === 'launch' ? 'launches' : page}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  ({ launches: launchesPage, 'company-news': companyNews, compare: comparePage, profiles: () => profilePage(id), launch: () => launchPage(id), 'space-news': spaceNews }[page] || launchesPage)();
  drawSide();
}
const busy = () => ['SELECT', 'INPUT'].includes(document.activeElement?.tagName) || main.querySelector('details[open]:not(.panel details), iframe');
function soften(pages) { if (!pages.includes(route()[0]) || busy()) return; const y = scrollY; render(); scrollTo(0, y); }

function showTip(t, x, y) {
  tip.innerHTML = `<b>${h(t.dataset.tip)}</b>${h(t.dataset.tip2 || '')}`; tip.hidden = false;
  const r = tip.getBoundingClientRect(); tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2))}px`; tip.style.top = `${y - r.height - 14 < 8 ? y + 20 : y - r.height - 14}px`;
}
const hideTip = () => { tip.hidden = true; };
document.addEventListener('pointermove', (e) => { const t = e.target.closest?.('[data-tip]'); t ? showTip(t, e.clientX, e.clientY) : hideTip(); });
document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-tip]'); if (t) { const r = t.getBoundingClientRect(); showTip(t, r.left + Math.min(r.width / 2, 120), r.top); } });
document.addEventListener('focusout', hideTip); document.addEventListener('scroll', hideTip, { passive: true });

const themeBtn = document.getElementById('theme');
const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
const labelTheme = () => { themeBtn.textContent = isDark() ? 'Light' : 'Dark'; themeBtn.setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} colors`); };
themeBtn.onclick = () => { const t = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* fine */ } labelTheme(); };
labelTheme();

let lastPage = '';
addEventListener('hashchange', () => { render(); const now = location.hash; if (now !== lastPage) { scrollTo(0, 0); main.focus({ preventScroll: true }); } lastPage = now; });
let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw && route()[0] === 'launches' && document.getElementById('rail')) { rw = innerWidth; drawRail(allLaunches()); } });

await loadLocal(); render();
refreshNews().then(() => soften(['space-news', 'company-news', 'profiles']));
refreshLaunches().then(() => { soften(['launches', 'profiles']); drawSide(); });
setInterval(() => { const [p, id] = route(); if (p === 'launch' && !busy()) getDetail(id).then((g) => { if (g && route()[1] === id && !busy() && scrollY < 200) flightPage(main, g.d, g); }); }, 10 * 60e3 + 5000);
setInterval(() => refreshNews().then(() => soften(['space-news', 'company-news'])), NEWS_EVERY);
setInterval(() => refreshLaunches().then(() => soften(['launches'])), LAUNCHES_EVERY);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.newsAt && Date.now() - new Date(S.newsAt) > NEWS_EVERY) refreshNews().then(() => soften(['space-news', 'company-news'])); });
