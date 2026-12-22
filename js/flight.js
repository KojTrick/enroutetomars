// The page for one launch: live video, flight tracker, photos of each stage, hardware and updates.
import { h, link, F, fmt, ago } from './util.js';
import { rocketPage } from './rockets.js';
export { rocketCards } from './rockets.js';
import { rocketFor, photo, commons } from './rockets.js';

/* ---------- words ---------- */
const PLAIN = {
  'GO for Prop Load': 'Go for fueling', 'Stage 1 LOX Load': 'Oxygen loading, booster', 'Stage 2 LOX Load': 'Oxygen loading, upper stage', 'Stage 1 LNG Load': 'Methane loading, booster', 'Stage 2 LNG Load': 'Methane loading, upper stage',
  'Prop Load': 'Fueling begins', 'Engine Chill': 'Engines chilled', 'Stage 1 Propellant Load Complete': 'Booster fueled', 'Stage 2 Propellant Load Complete': 'Upper stage fueled', 'GO for Launch': 'Go for launch', 'Flame Deflector Activation': 'Water deluge on',
  Ignition: 'Engines ignite', 'Max-Q': 'Peak air pressure on the rocket', MECO: 'Main engines off', 'SRB Separation': 'Side boosters drop away', 'Stage 2 Separation': 'Stages separate', 'Fairing Separation': 'Nose cone opens',
  'Booster Boostback Burn Startup': 'Booster turns back', 'Booster Boostback Burn Shutdown': 'Boostback burn ends', 'Stage 1 Landing Burn': 'Booster landing burn', 'Stage 1 Landing': 'Booster touchdown', 'Orbital Insertion Burn Start': 'Burn into orbit', 'Orbital Insertion Burn End': 'In orbit',
  'Payload Separation': 'Payload released', 'Payload Deployment Sequence Start': 'Payload release begins', 'Payload Deployment Sequence End': 'Payload release ends', 'Starship Return Check': 'Ship health check', 'Deorbit Burn Start': 'Deorbit burn', 'Deorbit Burn End': 'Deorbit burn ends', 'Atmospheric Entry': 'Ship enters the atmosphere',
  'Starship Transonic': 'Ship slows to the speed of sound', 'Starship Subsonic': 'Ship below the speed of sound', 'Starship Landing Burn': 'Ship landing burn', 'Landing Flip': 'Ship flips upright', 'Starship Landing': 'Ship at the tower', 'Starship Catch': 'Tower catches the ship',
};
const plain = (e) => PLAIN[e.name] || e.name.replace(/^SES-(\d)$/, (_, n) => (n === '1' ? 'Upper stage engine on' : 'Upper stage engine on again')).replace(/^SECO-(\d)$/, 'Upper stage engine off').replace(/Startup$/, 'begins').replace(/Shutdown$/, 'ends');
export function clock(s) {
  const a = Math.abs(Math.round(s)); const p = (n) => String(n).padStart(2, '0'); const hh = Math.floor(a / 3600);
  return `T${s < 0 ? '−' : '+'}${hh ? `${hh}:${p(Math.floor(a / 60) % 60)}` : Math.floor(a / 60)}:${p(a % 60)}`;
}
const inWords = (s) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`; };
const isTower = (l) => /^OL[MP]/.test(l?.code || '') || /launch mount/i.test(l?.place || '');
const isShipAtSea = (l) => l?.type === 'ASDS' || /drone/i.test(l?.typeName || '');
export function returnLine(l, what = 'Booster') {
  if (!l || !l.attempt) return `${what} not recovered`;
  if (isTower(l)) return l.success === true ? 'Caught by the tower’s chopstick arms' : l.success === false ? 'Tower catch did not succeed' : 'Tower catch planned';
  const where = l.place ? ` ${isShipAtSea(l) ? 'on the ship' : 'at'} ${l.place}` : '';
  return l.success === true ? `Landed${where}` : l.success === false ? `Lost while landing${where}` : `Landing planned${where}`;
}

/* ---------- where each vehicle is at a given second ---------- */
const PAD = [330, 352]; const ORBIT_Y = 62; const CATCH_Y = 323; const LAP = 5400;
const find = (tl, re) => tl.find((e) => re.test(e.name))?.t;
const last = (tl, re) => tl.filter((e) => re.test(e.name)).at(-1)?.t;
function plan(d) {
  const tl = d.timeline.filter((e) => e.t >= -60); const sep = find(tl, /^Stage 2 Separation|^Stage Separation/) ?? (find(tl, /^MECO/) ?? 160) + 3;
  const late = sep > 300; const S = late ? [600, 112] : [440, 196];
  const orbitAt = find(tl, /^Orbital Insertion Burn End/) ?? find(tl, /^SECO-1/) ?? sep + 380;
  const stack = [[0, ...PAD], [find(tl, /^Max-Q/) ?? Math.min(65, sep / 2), 340, 296], ...(late ? [[find(tl, /^SRB/) ?? sep * 0.3, 385, 226]] : []), [sep, ...S]];
  const b = d.boosters[0]; const bl = b?.landing; let booster = null; let touch = null;
  if (bl?.attempt) {
    touch = last(tl, /^(Stage 1|Booster|First Stage) (Landing|Catch|Touchdown)$/) ?? sep + (isShipAtSea(bl) ? 360 : 260);
    const burn = last(tl, /^(Stage 1|Booster) Landing Burn/) ?? touch - 25; const entry = find(tl, /Entry Burn/) ?? sep + (burn - sep) * 0.62;
    booster = isShipAtSea(bl)
      ? [[sep, ...S], [sep + (entry - sep) * 0.5, 520, 150], [entry, 590, 208], [burn, 632, 318], [touch, 636, 350]]
      : [[sep, ...S], [find(tl, /Boostback Burn Startup/) ?? sep + 8, 452, 184], [find(tl, /Boostback Burn Shutdown/) ?? sep + 45, 458, 152], [entry, 400, 204], [burn, 341, 306], [touch, PAD[0], isTower(bl) ? CATCH_Y : PAD[1]]];
  } else if (b || !late) booster = [[sep, ...S], [sep + 90, S[0] + 80, S[1] - 34], [sep + 300, S[0] + 190, 356]];
  const upper = [[sep, ...S], [sep + (orbitAt - sep) * 0.4, late ? 700 : 580, late ? 84 : 108], [orbitAt, late ? 800 : 740, ORBIT_Y]];
  const ship = d.ships.find((s) => s.landing?.attempt && s.reusableStage); const down = find(tl, /^Deorbit Burn Start/); let back = null;
  if (ship && down) {
    const end = last(tl, /^Starship (Catch|Landing)$/) ?? down + 3400;
    back = [[down, 0, ORBIT_Y], [find(tl, /^Atmospheric Entry/) ?? down + 2000, 120, 104], [find(tl, /Transonic/) ?? end - 180, 282, 208], [find(tl, /Landing Burn$/) && last(tl, /^Starship Landing Burn/) || end - 18, 318, 292], [end, PAD[0], CATCH_Y]];
  }
  const lastEvent = Math.max(tl.at(-1)?.t ?? 0, touch ?? 0, orbitAt);
  return { sep, stack, booster, boosterEnds: booster?.at(-1)[0], touch, upper, orbitAt, back, ship, down, end: lastEvent, hasClock: d.timeline.filter((e) => e.t > 0).length >= 3 };
}
// Smooth curve through the points (Catmull-Rom), readable by time.
function at(points, t) {
  if (t <= points[0][0]) return points[0].slice(1); const n = points.length;
  if (t >= points[n - 1][0]) return points[n - 1].slice(1);
  let i = 0; while (t > points[i + 1][0]) i++;
  const [a, b, c, e] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]]; const u = (t - b[0]) / (c[0] - b[0] || 1);
  return [1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * u * u * u));
}
const path = (pts) => { let s = ''; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j <= 14; j++) { const p = at(pts, pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * j) / 14 + (j === 14 ? -1e-6 : 0)); s += `${s ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; } return s; };
function shipAt(P, t) {
  if (t <= P.orbitAt) return at(P.upper, t);
  if (P.back && t >= P.down) return at(P.back, t);
  const x0 = P.upper.at(-1)[1];
  if (P.back) { const first = 1000 - x0; const laps = Math.max(0, Math.round((P.down - P.orbitAt) / LAP - first / 1000)); return [(x0 + ((t - P.orbitAt) / (P.down - P.orbitAt)) * (first + laps * 1000)) % 1000, ORBIT_Y]; }
  return [(x0 + ((t - P.orbitAt) / LAP) * 1000) % 1000, ORBIT_Y];
}

/* ---------- tracker ---------- */
let timer; export function stopFlight() { clearInterval(timer); timer = null; }
function trackerHTML(d, P) {
  const b = d.boosters[0]; const tower = isTower(b?.landing) || isTower(P.ship?.landing); const sea = isShipAtSea(b?.landing);
  const failed = d.outcome === 'failure';
  return `<section class="track-box" id="tracker"><div class="track-head"><h2>Flight tracker</h2><div class="track-clock" id="tk" aria-live="off"></div></div>
  <div class="sky"><svg viewBox="0 0 1000 400" role="img" aria-label="Diagram of the flight path from liftoff to orbit${b?.landing?.attempt ? ', with the booster’s return' : ''}${P.back ? ' and the ship’s return' : ''}">
    <line x1="0" x2="1000" y1="172" y2="172" class="edge"/><text x="12" y="165">Edge of space, 100 km</text><text x="988" y="42" text-anchor="end">Orbit</text>
    <path d="M0 ${ORBIT_Y}H1000" class="orbit"/><path d="M0 366Q500 350 1000 366V400H0Z" class="ground"/><path d="M0 366Q500 350 1000 366" class="horizon"/>
    <path d="${path(P.stack)}" class="p-stack"/>${P.booster ? `<path d="${path(P.booster)}" class="p-boost"/>` : ''}<path d="${path(P.upper)}" class="p-ship"/>${P.back ? `<path d="${path(P.back)}" class="p-ship"/>` : ''}
    <g class="tower" transform="translate(${PAD[0] + 14} 0)"><path d="M0 358V290M10 358V290M0 290H10M0 306L10 322M0 322L10 338M0 338L10 354"/>${tower ? '<path class="arms" id="arms" d="M0 312H-26M0 318H-26"/>' : '<path d="M0 312H-8"/>'}</g>
    ${sea ? '<path class="boat" d="M612 354H664L656 364H620Z"/>' : ''}
    <g id="m-boost" class="mk boost"><path d="M-4 9V-9H4V9ZM-7 9H7"/></g><g id="m-ship" class="mk ship"><path d="M-4 8V-4Q0 -13 4 -4V8Z"/></g>
    <text id="l-boost" class="lab"></text><text id="l-ship" class="lab"></text></svg></div>
  ${P.hasClock ? `<div class="scrub"><button type="button" class="quiet" id="t-live">Now</button><button type="button" class="quiet" id="t-play">Play</button><input type="range" id="t-range" min="0" max="1000" value="0" aria-label="Move through the flight"></div>` : ''}
  <dl class="reads"><div><dt>${h(b?.serial || (P.booster && b ? 'Booster' : 'First stage'))}</dt><dd id="r-boost"></dd></div><div><dt>${h(P.ship?.serial || d.ships[0]?.serial || 'Upper stage and payload')}</dt><dd id="r-ship"></dd></div><div><dt>Next step</dt><dd id="r-next"></dd></div></dl>
  <p class="note">${failed ? 'This flight failed. The diagram shows the plan, not what happened. ' : ''}${P.hasClock ? 'Positions follow the published flight timeline and are updated with confirmed landings. They are not live radar data, and the drawing is not to scale.' : 'No timeline has been published for this flight, so the diagram shows the usual path without a clock.'}</p></section>`;
}
function runTracker(d, P) {
  const $ = (id) => document.getElementById(id); if (!$('tk')) return;
  const net = +new Date(d.net); const tl = d.timeline.filter((e) => e.t >= -60); const marks = [-20, ...new Set(tl.map((e) => Math.max(-20, e.t)))].sort((a, b) => a - b);
  if (P.touch && !marks.includes(P.touch)) { marks.push(P.touch); marks.sort((a, b) => a - b); }
  const toT = (v) => { const f = (v / 1000) * (marks.length - 1); const i = Math.min(marks.length - 2, Math.floor(f)); return marks[i] + (marks[i + 1] - marks[i]) * (f - i); };
  const toV = (t) => { if (t >= marks.at(-1)) return 1000; if (t <= marks[0]) return 0; let i = 0; while (t > marks[i + 1]) i++; return ((i + (t - marks[i]) / (marks[i + 1] - marks[i] || 1)) / (marks.length - 1)) * 1000; };
  const real = () => (Date.now() - net) / 1000; const flying = () => { const t = real(); return t > -3600 && t < P.end + 900 && d.outcome !== 'failure'; };
  let mode = flying() ? 'live' : 'hold'; let T = mode === 'live' ? real() : P.hasClock && d.outcome !== 'pending' ? P.end : -10; let playV = 0;
  const b = d.boosters[0]; const bl = b?.landing; const sl = P.ship?.landing;
  const draw = () => {
    const now = mode === 'live' ? real() : T; const t = P.hasClock ? now : 0; const isNow = mode === 'live';
    $('tk').innerHTML = P.hasClock ? `${clock(now)}<span>${isNow ? (now < 0 ? 'Counting down' : 'Flying now') : mode === 'play' ? 'Replay' : d.outcome === 'pending' ? 'Preview' : 'Flight plan'}</span>` : '';
    const sp = t < P.sep ? at(P.stack, t) : shipAt(P, t); const bp = t < P.sep ? null : P.booster && at(P.booster, t);
    const put = (g, l, p, name, side) => { $(g).setAttribute('transform', p ? `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})` : 'translate(-99 -99)'); $(l).textContent = p ? name : ''; if (p) { const left = side === 'l' || p[0] > 860; $(l).setAttribute('x', p[0] + (left ? -14 : 14)); $(l).setAttribute('y', p[1] + (Math.abs(p[1] - ORBIT_Y) < 3 ? -12 : 5)); $(l).setAttribute('text-anchor', left ? 'end' : 'start'); } };
    const home = P.back && t >= P.boosterEnds && bl?.attempt && t > P.down + 1500; // keep the labels apart at the tower
    put('m-ship', 'l-ship', sp, t < P.sep ? '' : P.ship?.serial || 'Upper stage', t > (P.back?.[1][0] ?? 1e9) ? 'l' : 'r');
    put('m-boost', 'l-boost', home || (bp && !bl?.attempt && t > P.boosterEnds) ? null : bp, b?.serial || 'First stage', bl?.attempt && !isShipAtSea(bl) && t > P.sep + 60 ? 'l' : 'r');
    if ($('arms')) $('arms').setAttribute('transform', (P.touch && t >= P.touch && isTower(bl) && !home) || (P.back && t >= P.back.at(-1)[0]) ? 'translate(4 0) scale(.9 1)' : '');
    const past = d.outcome !== 'pending';
    $('r-boost').textContent = !P.hasClock || (past && !isNow && mode === 'hold') ? returnLine(bl) : t < 0 ? (bl?.attempt ? returnLine({ ...bl, success: null }) : 'On the pad') : t < P.sep ? 'Lifting the whole rocket' : !bl?.attempt ? 'Falling back, not recovered' : t < P.touch ? (isTower(bl) ? 'Flying back to the tower' : 'Coming down to land') : isNow || past ? returnLine(bl) + (bl.success === null ? ', result awaited' : '') : 'Landed, if all goes to plan';
    const shipEnd = P.back?.at(-1)[0];
    $('r-ship').textContent = d.outcome === 'failure' && mode === 'hold' ? 'Did not complete the mission' : t < 0 || !P.hasClock ? (past ? 'Mission flown' : 'On top of the rocket') : t < P.sep ? 'Riding the booster' : t < P.orbitAt ? 'Climbing to orbit' : P.back && t >= shipEnd ? (sl.success === null ? 'Due at the tower, result awaited' : returnLine(sl, 'Ship')) : P.back && t >= P.down ? 'Coming home' : P.back ? `In orbit, heads home in ${inWords(P.down - t)}` : t >= P.end ? 'In orbit, planned steps complete' : 'In orbit';
    const nx = tl.find((e) => e.t > t); $('r-next').textContent = P.hasClock ? (nx ? `${plain(nx)}${isNow ? ` in ${nx.t - t < 90 ? `${Math.round(nx.t - t)} sec` : inWords(nx.t - t)}` : ` at ${clock(nx.t)}`}` : 'Flight plan complete') : '–';
    document.querySelectorAll('.tl li[data-t]').forEach((li) => { li.classList.toggle('done', +li.dataset.t <= t); });
    if ($('t-range') && mode !== 'drag') $('t-range').value = toV(t);
    if ($('t-play')) $('t-play').textContent = mode === 'play' ? 'Pause' : 'Play'; if ($('t-live')) { $('t-live').hidden = !flying(); $('t-live').setAttribute('aria-pressed', isNow); }
  };
  const loop = (ms) => { stopFlight(); timer = setInterval(() => { if (!document.getElementById('tk')) return stopFlight(); if (mode === 'play') { playV += 2.2; if (playV >= 1000) { playV = 1000; mode = 'hold'; loop(1000); } T = toT(playV); } draw(); }, ms); };
  if ($('t-range')) {
    $('t-range').oninput = (e) => { mode = 'hold'; T = toT(+e.target.value); loop(1000); mode = 'drag'; draw(); mode = 'scrub'; };
    $('t-play').onclick = () => { if (mode === 'play') { mode = 'scrub'; loop(1000); } else { playV = toV(T) >= 999 || mode === 'live' ? 0 : toV(T); mode = 'play'; loop(60); } draw(); };
    $('t-live').onclick = () => { mode = 'live'; loop(1000); draw(); };
  }
  draw(); loop(1000);
}

/* ---------- video ---------- */
const ytId = (u) => /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u || '')?.[1];
const onX = (u) => /^https:\/\/(x|twitter)\.com\//.test(u || '');
function videoHTML(d) {
  const over = d.outcome !== 'pending'; const score = (v) => (v.live ? 8 : 0) + (/^official/i.test(v.kind) ? 4 : /re-stream/i.test(v.kind) ? -4 : 0) + (v.lang === 'en' || !v.lang ? 2 : 0) + (v.end ? 0 : 1);
  const vids = [...d.videos].sort((a, b) => score(b) - score(a)); const yt = vids.filter((v) => ytId(v.url)); const other = vids.filter((v) => !ytId(v.url)); const main = yt[0];
  if (!vids.length) return `<section class="video"><h2>Live coverage</h2><p class="lede">No stream has been announced yet. Links usually appear in the last day before launch.</p></section>`;
  return `<section class="video"><h2>${vids.some((v) => v.live) ? 'Live now' : over ? 'Watch it again' : 'Live coverage'}</h2>
    ${other.map((v) => `<a class="stream" href="${link(v.url)}" target="_blank" rel="noopener"><b>${v.live ? '<i class="on"></i>' : ''}${onX(v.url) ? `Watch ${/^official/i.test(v.kind) ? 'the official stream' : 'the stream'} on X` : `Watch on ${h(v.by)}`}</b><span>${h(v.title)}. ${onX(v.url) ? 'X does not allow its broadcasts to play on other sites, so this opens X.' : ''}</span></a>`).join('')}
    ${main ? `<div class="player" id="player">${poster(main)}</div>${yt.length > 1 ? `<div class="vlist" role="group" aria-label="Choose a stream">${yt.map((v, i) => `<button type="button" data-v="${i}" aria-pressed="${!i}">${v.live ? '<i class="on"></i>' : ''}<b>${h(v.by)}</b><span>${h(v.kind || 'Stream')}</span></button>`).join('')}</div>` : ''}` : ''}</section>`;
  }
const poster = (v) => `<button type="button" class="poster" data-yt="${ytId(v.url)}" aria-label="${h(`Play ${v.title}`)}">${v.image ? `<img src="${link(v.image)}" alt="" loading="lazy">` : ''}<span class="go"></span><span class="cap">${h(v.title)}</span></button>`;
function wireVideo(d, root) {
  const over = [...d.videos]; const box = root.querySelector('#player'); if (!box) return;
  box.onclick = (e) => { const p = e.target.closest('.poster'); if (p) box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${p.dataset.yt}?autoplay=1" title="Launch video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; };
  const list = root.querySelector('.vlist'); if (!list) return;
  list.onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; list.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const v = over.filter((q) => q.by === b.querySelector('b').textContent && ytId(q.url)).find(Boolean); if (v) box.innerHTML = poster(v); };
}

/* ---------- pictures of each stage ---------- */
function steps(d, P) {
  const tl = d.timeline; const b = d.boosters[0]; const bl = b?.landing; const t = (re) => find(tl, re); const S = [];
  S.push(['pad', 'On the pad', 'The rocket stands upright while crews load fuel and check the weather and every system.', t(/Prop Load$|LOX Load/)]);
  S.push(['liftoff', 'Engines light and it lifts off', 'The engines build to full power, then the rocket leaves the pad. It clears the tower within seconds.', 0]);
  S.push(['climb', 'Climbing through the atmosphere', 'The rocket tips over as it climbs, trading height for sideways speed. Air pressure on it peaks about a minute in, then falls away.', t(/^Max-Q/)]);
  S.push(['separation', d.timeline.some((e) => /^SRB/.test(e.name)) ? 'Boosters fall away' : 'The stages separate', 'The lower part has used most of its fuel. It drops away and the upper stage carries on alone.', t(/^SRB/) ?? t(/^Stage 2 Separation/)]);
  if (bl?.attempt) {
    S.push(['return', 'The booster turns back', isTower(bl) ? 'The booster flips around and fires its engines to fly back towards the launch tower.' : 'The booster flips around and fires its engines to slow down and steer towards its landing spot.', t(/Boostback Burn Startup|Entry Burn/)]);
    S.push(['landing', isTower(bl) ? 'The chopsticks catch it' : 'The booster lands', isTower(bl) ? 'It slows to a hover beside the tower, and the two steel arms close around it.' : 'It fires its engines one last time and sets down upright.', last(tl, /^(Stage 1|Booster) (Landing|Catch)$/), bl]);
  }
  S.push(['space', 'In space', `The upper stage reaches orbit${d.mission ? ' and delivers its cargo' : ''}.`, t(/^Payload/) ?? t(/^SECO-1/)]);
  if (P.back) S.push(['ship', 'The ship comes home', 'The ship drops out of orbit, glows through the atmosphere belly first, flips upright and aims for the same tower.', P.down, P.ship.landing]);
  return S;
}
function stepsHTML(d, P) {
  const rk = rocketFor(d.rocket); const used = new Set();
  const own = (i, why) => (i && !used.has(i.url) ? (used.add(i.url), { html: `<a href="${link(i.url)}" target="_blank" rel="noopener"><img src="${link(i.url)}" alt="${h(i.name)}" loading="lazy" onerror="this.closest('figure').remove()"></a>`, cap: `${h(i.name)}. ${h(why)}`, by: `${h(i.credit)}${i.license ? `, ${h(i.license)}` : ''}` }) : null);
  const lib = (k) => { const p = rk?.photos.find((q) => q.phase === k && !used.has(q.slug)) || (k === 'liftoff' && rk?.photos.find((q) => q.phase === 'ignition')); if (!p) return null; used.add(p.slug); return photo(p); };
  const pick = (k) => lib(k) || (k === 'pad' ? own(d.padImage, 'The launch site.') : k === 'liftoff' ? own(d.rocketImage || d.image, '') : k === 'ship' ? own(d.ships[0]?.image, '') : null);
  return `<section><h2>The flight, stage by stage</h2><p class="lede">${rk?.photos.length ? 'Photos marked “earlier flight” show the same type of rocket. Select a photo to open it at full size.' : 'Select a photo to open it at full size.'}</p>
    <ol class="stages">${steps(d, P).map(([k, title, text, t, l]) => { const p = pick(k); return `<li class="${p ? '' : 'bare'}">${p ? `<figure>${p.html}<figcaption>${p.cap} <span>Photo: ${p.by}</span></figcaption></figure>` : ''}<div>${t != null ? `<b class="when-t">${clock(t)}</b>` : ''}<h3>${h(title)}</h3><p>${h(text)}</p>${l ? `<p class="res ${l.success === true ? 'ok' : l.success === false ? 'no' : ''}">${h(returnLine(l, k === 'ship' ? 'Ship' : 'Booster'))}</p>` : ''}</div></li>`; }).join('')}</ol><div id="own-photos"></div></section>`;
}

/* ---------- updates and X posts ---------- */
const postId = (u) => /^https:\/\/(?:x|twitter)\.com\/\w+\/status\/(\d+)/.exec(u || '')?.[1];
export const posts = (updates) => updates.map((u) => `<li><b>${h(fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(u.at)))}</b><span>${h(u.text)} ${postId(u.url) ? `<button type="button" class="as-link" data-post="${postId(u.url)}">Show the post on X</button>` : u.url ? `<a href="${link(u.url)}" target="_blank" rel="noopener">Source</a>` : ''}</span></li>`).join('');
document.addEventListener('click', (e) => { // posts load from X only when asked for
  const b = e.target.closest?.('[data-post]'); if (!b) return; const f = document.createElement('iframe');
  f.src = `https://platform.twitter.com/embed/Tweet.html?id=${b.dataset.post}&dnt=true&theme=${getComputedStyle(document.documentElement).colorScheme}`; f.className = 'xpost'; f.title = 'Post on X'; f.loading = 'lazy'; b.replaceWith(f);
});

/* ---------- the page ---------- */
export function flightPage(main, d, { stale } = {}) {
  const P = plan(d); const date = new Date(d.net); const over = d.outcome !== 'pending'; const known = !d.precision || ['SEC', 'MIN', 'HR'].includes(d.precision);
  const state = d.statusAbbrev === 'Deployed' ? 'Payload delivered' : { success: 'Success', failure: 'Failed', partial: 'Partial failure' }[d.outcome] || (d.statusAbbrev === 'Go' ? 'Confirmed' : d.status);
  const spec = d.spec; const n = (v, u) => (v == null ? '' : `${(+v).toLocaleString('en-GB', { maximumFractionDigits: 1 })} ${u}`);
  const rows = (o) => o.filter(([, v]) => v).map(([a, v]) => `<li><b>${h(a)}</b><span>${v}</span></li>`).join('');
  main.innerHTML = `<div class="fhero">${d.image ? `<img src="${link(d.image.url)}" alt="${h(d.image.name)}" onerror="this.remove()">` : ''}<div class="wrap"><a class="back" href="#/launches">All launches</a>
      <h1>${h(d.mission || d.name)}</h1><p>${h(d.rocket)}, ${h(d.provider)}</p>
      <p>${h(d.site)}. ${h(F.day.format(date))} ${date.getFullYear()}${known ? `, ${F.time.format(date)} your time` : ', time not set'}</p><p class="fstate ${d.outcome}">${h(state)}</p>
      ${d.image?.credit ? `<small>Photo: ${h(d.image.credit)}. ${h(d.image.name)}</small>` : ''}</div></div>
  <div class="wrap flight">
    ${d.failReason ? `<p class="fail"><b>What went wrong.</b> ${h(d.failReason)}</p>` : ''}
    ${trackerHTML(d, P)}${videoHTML(d)}
    <section><h2>The mission</h2><p class="lede" style="white-space:pre-line">${h(d.about || 'No description has been published yet.')}</p>
      <ul class="pairs">${rows([['Going to', h(d.orbit)], ['For', h(d.customer)], ['Launch pad', `${h(d.pad)}, ${h(d.site)}${d.mapUrl ? ` <a href="${link(d.mapUrl)}" target="_blank" rel="noopener">Map</a>` : ''}`], ['Weather', !over && d.weather != null ? `${d.weather}% chance of good conditions${d.weatherNote ? `. ${h(d.weatherNote)}` : ''}` : ''], ['This year', d.yearCount ? `Launch ${d.yearCount} for ${h(d.provider)}${d.worldYearCount ? `, orbital launch ${d.worldYearCount} worldwide` : ''}` : ''],
        ['Crew', d.ships.flatMap((s) => s.crew).map((c) => `${h(c.name)}${c.role ? ` (${h(c.role)})` : ''}`).join(', ')], ['Official pages', d.links.slice(0, 4).map((l) => `<a href="${link(l.url)}" target="_blank" rel="noopener">${h(l.by || l.title)}</a>`).join(', ')]])}</ul></section>
    ${stepsHTML(d, P)}
    <section><h2>The rocket</h2>${rocketPage(d.rocket)}
      <div class="two"><ul class="pairs">${rows([['Height', n(spec.height, 'm')], ['Diameter', n(spec.diameter, 'm')], ['Mass at liftoff', n(spec.mass, 't')], ['Thrust at liftoff', n(spec.thrust, 'kN')], ['Payload to low orbit', spec.leo ? n(spec.leo / 1000, 't') : ''], ['Payload to high transfer orbit', spec.gto ? n(spec.gto / 1000, 't') : ''], ['Record of this version', spec.flights ? `${spec.successes} successes in ${spec.flights} flights` : '']])}</ul>
      <ul class="pairs">${[...d.boosters.map((q) => [q.serial || 'Booster', `${q.flight ? `Flight ${q.flight} for this booster` : 'Booster'}${q.reused ? ', reused' : q.flight === 1 ? ', brand new' : ''}. ${h(returnLine(q.landing))}.`]), ...d.ships.map((q) => [q.serial || 'Spacecraft', `${h(q.landing ? (q.landing.success == null && q.reusableStage ? 'Return to the tower planned' : returnLine(q.landing, 'Ship')) : q.destination)}.`])].map(([a, v]) => `<li><b>${h(a)}</b><span>${v}</span></li>`).join('')}</ul></div></section>
    ${d.timeline.length ? `<section><h2>Timeline</h2><ol class="tl">${d.timeline.map((e) => `<li data-t="${e.t}"><b>${clock(e.t)}</b><span>${h(plain(e))}</span></li>`).join('')}</ol></section>` : ''}
    ${d.updates.length ? `<section><h2>Updates</h2><ul class="pairs">${posts(d.updates)}</ul></section>` : ''}
    <p class="sub">${d.updatedAt ? `Launch Library last changed this record ${ago(d.updatedAt)}. ` : ''}${stale ? 'The live source could not be reached, so this is the last saved copy.' : ''}</p></div>`;
  wireVideo(d, main); runTracker(d, P);
  if (over) commons(d).then((list) => { const el = document.getElementById('own-photos'); if (el && list.length) el.innerHTML = `<h3 style="margin-top:26px">Photos of this flight</h3><div class="shots">${list.map((p) => `<figure><a href="${link(p.full)}" target="_blank" rel="noopener"><img src="${link(p.thumb)}" alt="${h(p.title)}" loading="lazy"></a><figcaption>${h(p.title)} <span>Photo: ${h(p.by)}, ${h(p.lic)}, Wikimedia Commons</span></figcaption></figure>`).join('')}</div>`; }).catch(() => {});
}
