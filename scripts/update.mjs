// Refreshes the files in /data. Run by .github/workflows/update.yml, or locally with: node scripts/update.mjs
// Every step is independent: if one source is down, the last good file stays in place.
import { readFile, writeFile } from 'node:fs/promises';
import { LL2, SNAPI, slimLaunch, slimArticle } from '../js/shared.js';

const file = (name) => new URL(`../data/${name}`, import.meta.url);
const read = async (name, fallback) => {
  try { return JSON.parse(await readFile(file(name), 'utf8')); } catch { return fallback; }
};
const write = (name, value) => writeFile(file(name), JSON.stringify(value, null, 1) + '\n');

async function get(url) {
  const headers = { 'User-Agent': 'enroutetomars (GitHub Pages site)' };
  if (process.env.LL2_TOKEN && url.startsWith(LL2)) headers.Authorization = `Token ${process.env.LL2_TOKEN}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.json();
}

const now = new Date().toISOString();
const companies = (await read('companies.json', { companies: [] })).companies;
let failures = 0;
async function step(label, fn) {
  try { console.log(`${label}: ${await fn()}`); } catch (e) { failures++; console.warn(`${label}: kept previous data (${e.message})`); }
}

await step('Upcoming launches', async () => {
  const r = await get(`${LL2}/launches/upcoming/?mode=normal&limit=100`);
  if (!r.results?.length) throw new Error('empty response');
  await write('launches.json', { updated: now, launches: r.results.map(slimLaunch) });
  return r.results.length;
});

await step('Launches this year', async () => {
  const year = new Date().getUTCFullYear();
  const old = await read('year.json', {});
  const complete = old.year === year && old.complete;
  const byId = new Map(complete ? old.launches.map((l) => [l.id, l]) : []);
  let url = `${LL2}/launches/previous/?mode=normal&limit=100&net__gte=${year}-01-01T00:00:00Z`;
  for (let page = 0; url && page < (complete ? 1 : 6); page++) {
    const r = await get(url);
    for (const l of r.results.map(slimLaunch)) {
      byId.set(l.id, { id: l.id, name: l.name, net: l.net, outcome: l.outcome, provider: l.provider, providerId: l.providerId, country: l.country, countryName: l.countryName, site: l.site });
    }
    url = r.next;
  }
  const launches = [...byId.values()].filter((l) => new Date(l.net).getUTCFullYear() === year).sort((a, b) => b.net.localeCompare(a.net));
  await write('year.json', { updated: now, year, complete: true, launches });
  return launches.length;
});

await step('Company flight records', async () => {
  const found = new Map();
  for (const type of [3, 5]) { // 3 = commercial, 5 = private
    const r = await get(`${LL2}/agencies/?mode=detailed&type__id=${type}&limit=60&ordering=-total_launch_count`);
    for (const a of r.results) found.set(a.id, a);
  }
  const old = await read('records.json', { records: {} });
  const records = { ...old.records };
  let changed = false;
  for (const c of companies) {
    const a = found.get(c.ll);
    if (!a || !Number.isInteger(a.total_launch_count)) continue; // never replace a record with a blank
    const next = {
      success: a.successful_launches, failure: a.failed_launches, pending: a.pending_launches,
      landings: a.successful_landings, landingAttempts: a.attempted_landings, streak: a.consecutive_successful_launches,
    };
    const prev = records[c.id];
    if (!prev || prev.success !== next.success || prev.failure !== next.failure) changed = true;
    records[c.id] = next;
  }
  await write('records.json', { updated: now, records });
  if (changed) {
    const history = await read('history.json', []);
    const day = now.slice(0, 10);
    const entry = { date: day, records: Object.fromEntries(Object.entries(records).map(([k, v]) => [k, [v.success, v.failure]])) };
    await write('history.json', [...history.filter((h) => h.date !== day), entry]);
  }
  return `${found.size} agencies read`;
});

await step('News', async () => {
  const r = await get(`${SNAPI}/articles/?limit=200`);
  if (!r.results?.length) throw new Error('empty response');
  await write('news.json', { updated: now, articles: r.results.map(slimArticle) });
  return r.results.length;
});

if (failures === 4) { console.error('Every source failed.'); process.exitCode = 1; }
