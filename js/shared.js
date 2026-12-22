// Used by both the web page and scripts/update.mjs, so the two always agree.
export const LL2 = 'https://ll.thespacedevs.com/2.3.0';
export const SNAPI = 'https://api.spaceflightnewsapi.net/v4';

export function outcome(statusId) {
  if (statusId === 3 || statusId === 9) return 'success';
  if (statusId === 4) return 'failure';
  if (statusId === 7) return 'partial';
  return 'pending';
}

export function slimLaunch(l) {
  const country = l.pad?.country || l.pad?.location?.country;
  return {
    id: l.id,
    name: l.name,
    net: l.net,
    precision: l.net_precision?.abbrev || '',
    status: l.status?.name || '',
    statusAbbrev: l.status?.abbrev || '',
    outcome: outcome(l.status?.id),
    provider: l.launch_service_provider?.name || 'Unknown',
    providerId: l.launch_service_provider?.id ?? null,
    rocket: l.rocket?.configuration?.full_name || (l.name || '').split(' | ')[0],
    mission: l.mission?.name || (l.name || '').split(' | ')[1] || '',
    missionType: l.mission?.type || '',
    about: (l.mission?.description || '').slice(0, 420),
    orbit: l.mission?.orbit?.name || '',
    pad: l.pad?.name || '',
    site: l.pad?.location?.name || '',
    country: country?.alpha_2_code || '',
    countryName: country?.name || '',
  };
}

export function slimArticle(a) {
  const summary = (a.summary || '').replace(/\s+/g, ' ').replace(/The post .* appeared first on .*$/, '').trim();
  return {
    id: a.id,
    title: a.title,
    url: a.url,
    site: a.news_site,
    at: a.published_at,
    summary: summary.length > 170 ? summary.slice(0, 167).replace(/\s\S*$/, '') + '…' : summary,
  };
}

// Space travel = people or vehicles going somewhere: launches, crews, stations, Moon and Mars missions.
const TRAVEL = /\b(astronauts?|cosmonauts?|taikonauts?|crew(ed|s)?|spacewalks?|space station|iss|tiangong|liftoff|lift(s|ed)? off|launch(es|ed|ing|er|ers)?|rockets?|boosters?|starship|super heavy|falcon|dragon|starliner|soyuz|shenzhou|progress ms|cygnus|artemis|orion|new glenn|new shepard|vulcan|ariane|vega[- ]c|electron|neutron|long march|spaceflights?|spaceships?|spacecraft|spaceport|moon base|moon landing|lunar land(er|ers|ing)|blue moon|blue ghost|gateway|space tourism|space tourists?|docks?|docking|undock\w*|splashdown|re-?entry|suborbital|human exploration|to the moon|to mars)\b/gi;
// Archive picture posts and rover diaries are about looking, not travelling.
const NOT_TRAVEL = /\b(apod|picture of the day|curiosity blog|sols? \d+|telescope|hubble|webb|galax(y|ies)|exoplanets?|black holes?|supernova|nebula)\b/i;

export function isSpaceTravel(a) {
  if (NOT_TRAVEL.test(a.title)) return false;
  if ((a.title.match(TRAVEL) || []).length >= 1) return true;
  return new Set((a.summary.match(TRAVEL) || []).map((w) => w.toLowerCase())).size >= 2;
}

// Alternates the two pools, so any even number of stories is exactly half space travel.
export function halfTravel(articles, count) {
  const travel = articles.filter(isSpaceTravel);
  const other = articles.filter((a) => !isSpaceTravel(a));
  const pairs = Math.min(Math.floor(count / 2), travel.length, other.length);
  const mixed = [];
  for (let i = 0; i < pairs; i++) {
    const pair = [{ ...travel[i], travel: true }, { ...other[i], travel: false }];
    mixed.push(...pair.sort((x, y) => y.at.localeCompare(x.at)));
  }
  return { mixed, more: pairs < Math.min(travel.length, other.length), pairs };
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function matchesCompany(a, company) {
  const text = `${a.title} ${a.summary}`;
  return company.kw.some((k) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(k)}(?![\\p{L}\\p{N}])`, 'iu').test(text));
}
