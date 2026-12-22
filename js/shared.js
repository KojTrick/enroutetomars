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

// "PT2M18S", "-PT50M", "P0D", "P1DT2H" -> seconds from liftoff
export function seconds(iso) {
  const m = /^(-)?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso || '');
  if (!m) return null;
  return (m[1] ? -1 : 1) * ((+m[2] || 0) * 86400 + (+m[3] || 0) * 3600 + (+m[4] || 0) * 60 + (+m[5] || 0));
}
const pic = (i) => (i?.image_url ? { url: i.image_url, thumb: i.thumbnail_url || i.image_url, name: i.name || '', credit: i.credit || '', license: i.license?.name && i.license.name !== 'Unknown' ? i.license.name : '' } : null);
const landing = (l) => (l ? { attempt: !!l.attempt, success: l.success ?? null, about: l.description || '', place: l.landing_location?.name || '', code: l.landing_location?.abbrev || '', type: l.type?.abbrev || '', typeName: l.type?.name || '' } : null);

export function slimDetail(l) {
  const c = l.rocket?.configuration || {};
  return {
    ...slimLaunch(l),
    about: l.mission?.description || '',
    updatedAt: l.last_updated || '',
    image: pic(l.image), padImage: pic(l.pad?.image), rocketImage: pic(c.image), infographic: l.infographic || '',
    patch: l.mission_patches?.[0]?.image_url || '',
    live: !!l.webcast_live, weather: l.probability ?? null, weatherNote: l.weather_concerns || '', failReason: l.failreason || '',
    mapUrl: l.pad?.map_url || '', yearCount: l.agency_launch_attempt_count_year ?? null, worldYearCount: l.orbital_launch_attempt_count_year ?? null,
    customer: (l.mission?.agencies || []).map((a) => a.name).join(', '),
    spec: { height: c.length ?? null, diameter: c.diameter ?? null, mass: c.launch_mass ?? null, thrust: c.to_thrust ?? null, leo: c.leo_capacity ?? null, gto: c.gto_capacity ?? null, flights: c.total_launch_count ?? null, successes: c.successful_launches ?? null },
    boosters: (l.rocket?.launcher_stage || []).map((s) => ({ serial: s.launcher?.serial_number || '', type: s.type || '', flight: s.launcher_flight_number ?? null, reused: !!s.reused, about: s.launcher?.details || '', previous: s.previous_flight_date || '', landing: landing(s.landing) })),
    ships: (l.rocket?.spacecraft_stage || []).map((s) => ({ serial: s.spacecraft?.name || '', about: s.spacecraft?.description || '', destination: s.destination || '', reusableStage: /upper stage/i.test(s.spacecraft?.spacecraft_config?.type?.name || ''), image: pic(s.spacecraft?.image), landing: landing(s.landing), crew: (s.launch_crew || []).map((x) => ({ name: x.astronaut?.name || '', role: x.role?.role || '' })) })),
    timeline: (l.timeline || []).map((e) => ({ t: seconds(e.relative_time), name: e.type?.abbrev || '', about: e.type?.description || '' })).filter((e) => e.t != null && e.name !== 'Excitement Guaranteed').sort((a, b) => a.t - b.t),
    videos: (l.vid_urls || []).map((v) => ({ url: v.url, title: v.title || '', by: v.publisher || v.source || '', kind: v.type?.name || '', image: v.feature_image || '', live: !!v.live, start: v.start_time || '', end: v.end_time || '', lang: v.language?.code || '' })),
    links: (l.info_urls || []).map((v) => ({ url: v.url, title: v.title || v.source || v.url, by: v.source || '' })),
    updates: (l.updates || []).slice(0, 14).map((u) => ({ at: u.created_on, text: u.comment || '', url: u.info_url || '' })),
  };
}
