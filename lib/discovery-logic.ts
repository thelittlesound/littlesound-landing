// Pure rules for the discovery agent (lib/discovery.ts): which searches to
// run, which sites count as a provider's own, and what's already known.
// No network, no database: safe to test.

import { agesFromWords } from '@/lib/age-words';

export const DISCOVERY_REFRESH_DAYS = 30;

export interface DiscoveryArea {
  key: string;
  /** How the search names the area. */
  label: string;
  zips: string[];
  /** Discover neighborhood for what's found here (unless the AI says Citywide). */
  neighborhood: string;
  /** Short name for the Agent tab. */
  short: string;
  /** Neighboring places these families also use (named in the search prompt). */
  nearby: string;
}

export interface DiscoverySport {
  key: string;
  /** How the search names the sport. */
  label: string;
  category: string;
  /** Default subcategory; the AI may give a more specific one (e.g. "Pottery & Ceramics"). */
  subcategory: string;
  /** Short name for the Agent tab (defaults to the subcategory). */
  name?: string;
  /** Only these areas (area keys). Groups that serve the whole city are searched once, not twelve times. */
  areas?: string[];
}

// West Seattle and its neighbors first (decided 2026-11-16; Burien and South
// Park/Georgetown added 2026-11-17: go as deep as we can here before going
// wide). The closest suburbs added 2026-12-04 (decided 2026-11-22), nearest
// first: never-run searches go in this order. Add areas here to grow.
const SOUTH_END = 'Burien, Tukwila, SeaTac, Normandy Park';
const EASTSIDE = 'Bellevue, Kirkland, Redmond, Mercer Island';
export const DISCOVERY_AREAS: DiscoveryArea[] = [
  { key: 'west-seattle', short: 'West Seattle', label: 'West Seattle in Seattle (Alki, Admiral, the Junction, Morgan Junction, Fauntleroy, Arbor Heights)', zips: ['98116', '98136', '98126'], neighborhood: 'West Seattle', nearby: SOUTH_END },
  { key: 'delridge', short: 'Delridge', label: 'Delridge, High Point and Highland Park in West Seattle', zips: ['98106', '98126'], neighborhood: 'West Seattle', nearby: SOUTH_END },
  { key: 'white-center', short: 'White Center', label: 'White Center and Boulevard Park, just south of Seattle', zips: ['98146', '98168'], neighborhood: 'White Center', nearby: SOUTH_END },
  { key: 'south-park', short: 'South Park', label: 'South Park and Georgetown in south Seattle', zips: ['98108', '98134'], neighborhood: 'South Seattle', nearby: SOUTH_END },
  { key: 'burien', short: 'Burien', label: 'Burien and Normandy Park, just south of Seattle', zips: ['98166', '98148'], neighborhood: 'Burien', nearby: SOUTH_END },
  { key: 'tukwila', short: 'Tukwila', label: 'Tukwila, just south of Seattle', zips: ['98168', '98188'], neighborhood: 'Tukwila', nearby: 'Burien, SeaTac, Renton, Rainier Beach' },
  { key: 'renton', short: 'Renton', label: 'Renton, southeast of Seattle', zips: ['98055', '98056', '98057', '98058', '98059'], neighborhood: 'Renton', nearby: 'Tukwila, Newcastle, Rainier Beach' },
  { key: 'mercer-island', short: 'Mercer Island', label: 'Mercer Island, in Lake Washington between Seattle and Bellevue', zips: ['98040'], neighborhood: 'Mercer Island', nearby: 'Bellevue' },
  { key: 'shoreline', short: 'Shoreline', label: 'Shoreline, just north of Seattle (Richmond Beach, North City, Ridgecrest)', zips: ['98133', '98155', '98177'], neighborhood: 'Shoreline', nearby: 'Lake Forest Park, Edmonds, north Seattle' },
  { key: 'bellevue', short: 'Bellevue', label: 'Bellevue, on the Eastside across Lake Washington', zips: ['98004', '98005', '98006', '98007', '98008'], neighborhood: 'Bellevue', nearby: EASTSIDE },
  { key: 'kirkland', short: 'Kirkland', label: 'Kirkland, on the Eastside across Lake Washington', zips: ['98033', '98034'], neighborhood: 'Kirkland', nearby: EASTSIDE },
  { key: 'redmond', short: 'Redmond', label: 'Redmond, on the Eastside', zips: ['98052', '98053'], neighborhood: 'Redmond', nearby: EASTSIDE },
];

// Community groups (2027-01-01) mostly serve all of Seattle, so they get a
// city-wide search plus one each for the south end, north end and Eastside.
// Its neighborhood is never a real answer, so nothing is taken for "the area we searched".
export const CITY_AREA: DiscoveryArea = {
  key: 'seattle', short: 'All Seattle', label: 'the city of Seattle (Central District, Capitol Hill, Rainier Valley, Beacon Hill, downtown and every other neighborhood)',
  zips: ['98118', '98122', '98144', '98102', '98104', '98125'], neighborhood: 'Seattle', nearby: 'White Center, Burien, Shoreline, Bellevue',
};
const COMMUNITY_AREAS = ['seattle', 'burien', 'shoreline', 'bellevue'];

export const DISCOVERY_SPORTS: DiscoverySport[] = [
  { key: 'soccer', label: 'youth soccer clubs and leagues', category: 'Sports', subcategory: 'Soccer' },
  { key: 'baseball', label: 'youth baseball and softball leagues and select teams', category: 'Sports', subcategory: 'Baseball & Softball' },
  { key: 'basketball', label: 'youth basketball leagues, clubs and AAU teams', category: 'Sports', subcategory: 'Basketball' },
  { key: 'volleyball', label: 'youth volleyball clubs and leagues', category: 'Sports', subcategory: 'Volleyball' },
  { key: 'football', label: 'youth tackle and flag football leagues', category: 'Sports', subcategory: 'Football' },
  { key: 'lacrosse', label: 'youth lacrosse clubs', category: 'Sports', subcategory: 'Lacrosse' },
  { key: 'running', label: 'youth running, cross country and track clubs', category: 'Sports', subcategory: 'Running' },
  { key: 'swim-team', label: 'youth competitive swim teams', category: 'Swimming', subcategory: 'Swim Team' },
  { key: 'gymnastics', label: 'kids gymnastics, tumbling and cheer programs', category: 'Sports', subcategory: 'Gymnastics' },
  { key: 'martial-arts', label: 'kids martial arts schools (karate, taekwondo, jiu jitsu, judo)', category: 'Martial Arts', subcategory: 'Martial Arts' },
  { key: 'tennis', label: 'youth tennis and pickleball programs', category: 'Sports', subcategory: 'Tennis' },
  { key: 'skating', label: 'kids ice skating, hockey and roller skating programs', category: 'Sports', subcategory: 'Skating' },
  { key: 'ultimate', label: 'youth ultimate frisbee teams and leagues', category: 'Sports', subcategory: 'Ultimate' },
  { key: 'climbing', label: 'kids climbing and bouldering programs', category: 'Sports', subcategory: 'Climbing' },
  { key: 'wrestling', label: 'youth wrestling clubs', category: 'Sports', subcategory: 'Wrestling' },
  { key: 'water', label: 'youth rowing, sailing, kayaking and paddling programs', category: 'Outdoor', subcategory: 'Water Sports' },
  // Beyond sports (2026-11-17): every Discover category.
  { key: 'arts', name: 'Art', label: 'kids art classes and art studios (drawing, painting, pottery, crafts)', category: 'Arts', subcategory: 'Classes & Workshops' },
  { key: 'music', name: 'Music', label: 'kids music lessons, music schools, youth choirs and bands', category: 'Music', subcategory: 'Private Lessons' },
  { key: 'dance', name: 'Dance', label: 'kids dance studios and dance classes (ballet, hip hop, jazz, cultural dance)', category: 'Dance', subcategory: 'Multi-Style' },
  { key: 'theater', name: 'Theater', label: 'kids theater, acting and improv classes and youth productions', category: 'Theater', subcategory: 'Acting & Improv' },
  { key: 'stem', name: 'STEM', label: 'kids STEM classes: coding, robotics, science, engineering and chess', category: 'STEM', subcategory: 'Science' },
  { key: 'swim-lessons', name: 'Swim lessons', label: 'kids swim lessons and learn-to-swim programs', category: 'Swimming', subcategory: 'Group Lessons' },
  { key: 'camps', name: 'Day camps', label: 'summer day camps and school-break camps for kids', category: 'Camps', subcategory: 'Summer weeks' },
  { key: 'early', name: 'Early childhood', label: 'classes for toddlers and preschoolers, parent-and-me and baby programs (not daycare or full-time preschool)', category: 'Early Childhood', subcategory: 'Movement & Play' },
  { key: 'language', name: 'Language', label: 'kids language classes and weekend language schools', category: 'Language', subcategory: 'Group Classes' },
  { key: 'cooking', name: 'Cooking', label: 'kids cooking and baking classes and camps', category: 'Cooking', subcategory: 'Classes & Workshops' },
  { key: 'outdoor', name: 'Outdoor & nature', label: 'kids nature, outdoor education, environmental and gardening programs', category: 'Outdoor', subcategory: 'Nature & Forest' },
  { key: 'tutoring', name: 'Tutoring', label: 'tutoring, learning centers and academic enrichment classes for kids', category: 'Academic', subcategory: 'Tutoring & Enrichment' },
  { key: 'community-clubs', name: 'Scouts & clubs', label: 'scouting groups and youth clubs (Scouts, Girl Scouts, Camp Fire, 4-H, youth clubs)', category: 'Community', subcategory: 'Scouts & Clubs', areas: COMMUNITY_AREAS },
  { key: 'community-mentoring', name: 'Mentoring', label: 'youth mentoring programs a family can sign a child up for', category: 'Community', subcategory: 'Mentoring', areas: COMMUNITY_AREAS },
  { key: 'community-leadership', name: 'Leadership & service', label: 'youth leadership programs, youth councils and volunteer or service programs for kids and teens', category: 'Community', subcategory: 'Leadership & Service', areas: COMMUNITY_AREAS },
  { key: 'community-culture', name: 'Cultural groups', label: 'cultural youth programs run by community organizations (Black, Latino, Native, Asian, Pacific Islander, African and other cultural communities)', category: 'Community', subcategory: 'Culture & Identity', areas: COMMUNITY_AREAS },
  { key: 'community-lgbtq', name: 'LGBTQ+ youth', label: 'LGBTQ+ youth groups and programs for LGBTQ+ families with kids', category: 'Community', subcategory: 'Culture & Identity', areas: COMMUNITY_AREAS },
  { key: 'community-teen', name: 'Teen spaces', label: 'teen centers and ongoing drop-in programs for teens', category: 'Community', subcategory: 'Teen Spaces', areas: COMMUNITY_AREAS },
];

export interface DiscoveryQuery {
  key: string;
  sport: DiscoverySport;
  area: DiscoveryArea;
}

export function allQueries(): DiscoveryQuery[] {
  const out: DiscoveryQuery[] = [];
  for (const area of [CITY_AREA, ...DISCOVERY_AREAS])
    for (const sport of DISCOVERY_SPORTS)
      if (sport.areas ? sport.areas.includes(area.key) : area !== CITY_AREA) out.push({ key: `${sport.key}|${area.key}`, sport, area });
  return out;
}

/**
 * Searches due now, most overdue first: never run, then oldest. A search is due
 * DISCOVERY_REFRESH_DAYS after it last ran (and an hour after a failure, so a
 * bad run doesn't block the queue but isn't retried in a tight loop).
 */
export function dueQueries(
  lastRun: Map<string, { at: string | null; failed?: boolean }>,
  now: Date
): DiscoveryQuery[] {
  const nowMs = now.getTime();
  return allQueries()
    .map((q) => ({ q, r: lastRun.get(q.key) }))
    .filter(({ r }) => {
      if (!r?.at) return true;
      const age = nowMs - Date.parse(r.at);
      return r.failed ? age > 60 * 60 * 1000 : age > DISCOVERY_REFRESH_DAYS * 86_400_000;
    })
    .sort((a, b) => (a.r?.at ?? '').localeCompare(b.r?.at ?? ''))
    .map(({ q }) => q);
}

// Directories, news, social and booking marketplaces: fine for finding names,
// never the provider's own site (facts must come from the provider).
const NOT_OWN_SITE = [
  'classcub.com', 'enrichment.kids', 'parentmap.com', 'seattleschild.com', 'westseattleblog.com', 'westsideseattle.com',
  'whitecenternow.com', 'b-townblog.com', 'macaronikid.com', 'yelp.com', 'facebook.com', 'instagram.com', 'x.com',
  'twitter.com', 'tiktok.com', 'youtube.com', 'linkedin.com', 'nextdoor.com', 'google.com', 'goo.gl', 'mapquest.com',
  'yopki.com', 'atly.com', 'lessons.com', 'letsroll.co', 'activekids.com', 'active.com', 'eventbrite.com',
  'sawyer.com', 'hisawyer.com', 'care.com', 'thumbtack.com', 'tripadvisor.com', 'wikipedia.org', 'maxpreps.com',
  'charitynavigator.org', 'propublica.org', 'guidestar.org', 'wagives.org', 'givebutter.com', 'gofundme.com',
  'myclubscout.com', 'checkbook.org', 'localgymsandfitness.com', 'revgear.com', 'reclub.co', 'pickleheads.com',
  'jotform.com', 'linktr.ee', 'thehomeschoolmom.com', 'kidsoutandabout.com', 'patch.com',
];

// Platforms that host many organizations: the first path segment names the club.
const SHARED_HOSTS = ['clubs.bluesombrero.com', 'tshq.bluesombrero.com', 'sites.google.com', 'leagueapps.com', 'go.teamsnap.com', 'sportsengine.com'];

function parseUrl(url: string | null | undefined): URL | null {
  if (!url || typeof url !== 'string') return null;
  try {
    const u = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch {
    return null;
  }
}

function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** The provider's own website (not a directory, news site or social page). */
export function isOwnSite(url: string | null | undefined): boolean {
  const u = parseUrl(url);
  if (!u) return false;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!host.includes('.')) return false;
  return !NOT_OWN_SITE.some((d) => matchesDomain(host, d));
}

/** One key per organization's site: the host, plus the club's path on a shared platform. */
export function siteKey(url: string | null | undefined): string | null {
  const u = parseUrl(url);
  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (SHARED_HOSTS.some((d) => matchesDomain(host, d))) {
    const seg = u.pathname.split('/').filter(Boolean)[0];
    return seg ? `${host}/${seg.toLowerCase()}` : host;
  }
  return host;
}

export function normName(s: string | null | undefined): string {
  return (s ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(the|inc|llc|club|association|of|youth|seattle)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface Known {
  sites: Set<string>;
  names: Set<string>;
}

/** What Little Sound already lists or has suggested (any status, so dismissed ones never come back). */
export function buildKnown(rows: { business?: string | null; website?: string | null }[]): Known {
  const sites = new Set<string>();
  const names = new Set<string>();
  for (const r of rows) {
    const k = siteKey(r.website);
    if (k) sites.add(k);
    const n = normName(r.business);
    if (n) names.add(n);
  }
  return { sites, names };
}

/**
 * Where a program runs, as the AI reports it: a Seattle neighborhood, a nearby
 * city (Burien, Tukwila…) or "Citywide" for programs at many sites. Free text,
 * tidied: letters, spaces, apostrophes, hyphens, periods; title case kept.
 */
export function cleanNeighborhood(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim();
  if (!t || t.length > 40 || !/^[A-Za-z][A-Za-z .'’-]*$/.test(t)) return null;
  if (/^(seattle|citywide|city ?wide|multiple|various|many)( locations| sites)?$/i.test(t)) return 'Citywide';
  // "North Kirkland", "Downtown Bellevue" → the city (2026-12-04).
  const part = t.match(/^(?:north|south|east|west|downtown|central)\s+(bellevue|kirkland|redmond|renton|shoreline|burien|tukwila)$/i);
  if (part) return part[1][0].toUpperCase() + part[1].slice(1).toLowerCase();
  return t.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

// Where a ZIP code is, for listings. A street address on the provider's own
// site beats the AI's guess (2026-11-16: the agent labeled Sand Point and Lake
// Union programs "West Seattle" because that's where it was searching).
// Ambiguous ZIPs get the broader name.
export const ZIP_NEIGHBORHOODS: Record<string, string> = {
  '98116': 'West Seattle', '98126': 'West Seattle', '98136': 'West Seattle', '98106': 'West Seattle',
  '98146': 'White Center', '98108': 'South Seattle', '98134': 'SODO', '98144': 'Beacon Hill',
  '98118': 'Columbia City', '98178': 'Rainier Beach', '98122': 'Central District', '98104': 'Downtown',
  '98101': 'Downtown', '98154': 'Downtown', '98121': 'Belltown', '98109': 'Queen Anne', '98119': 'Queen Anne',
  '98199': 'Magnolia', '98102': 'Capitol Hill', '98112': 'Capitol Hill', '98105': 'University District',
  '98103': 'Fremont', '98107': 'Ballard', '98117': 'Ballard', '98115': 'Northeast Seattle', '98125': 'Lake City',
  '98133': 'North Seattle', '98177': 'North Seattle', '98155': 'Shoreline',
  '98166': 'Burien', '98148': 'Burien', '98168': 'Tukwila', '98188': 'Tukwila', '98158': 'SeaTac', '98198': 'SeaTac',
  '98004': 'Bellevue', '98005': 'Bellevue', '98006': 'Bellevue', '98007': 'Bellevue', '98008': 'Bellevue',
  '98033': 'Kirkland', '98034': 'Kirkland', '98052': 'Redmond', '98053': 'Redmond', '98040': 'Mercer Island',
  '98055': 'Renton', '98056': 'Renton', '98057': 'Renton', '98058': 'Renton', '98059': 'Renton',
  '98027': 'Issaquah', '98029': 'Issaquah', '98074': 'Sammamish', '98075': 'Sammamish',
};

/** Choices offered when an admin sets a listing's neighborhood. */
// Area buckets (Eastside, South End, North End) added 2026-12-06 for programs
// at several sites in one region; Phinney Ridge and Greenwood for venues there.
export const NEIGHBORHOOD_CHOICES = [
  ...Array.from(new Set(Object.values(ZIP_NEIGHBORHOODS))),
  'Georgetown', 'South Park', 'Delridge', 'Normandy Park', 'Des Moines', 'Phinney Ridge', 'Greenwood',
  'Citywide', 'Eastside', 'South End', 'North End',
].sort();

/** The neighborhood for an address, from its Seattle-area ZIP code. */
export function neighborhoodFromAddress(address: unknown): string | null {
  if (typeof address !== 'string') return null;
  const zip = address.match(/\b(98\d{3})(?:-\d{4})?\b/);
  return zip ? ZIP_NEIGHBORHOODS[zip[1]] ?? null : null;
}

export const LEVELS = ['rec', 'club'] as const;

export interface FoundClub {
  organization: string;
  title: string;
  website: string;
  sourceUrl: string;
  /** null = the agent couldn't confirm where it runs: an admin sets it before Add. */
  neighborhood: string | null;
  /** A more specific type the AI gave (e.g. "Pottery & Ceramics"), or null for the search's default. */
  subcategory: string | null;
  ageMin: number | null;
  ageMax: number | null;
  /** Their age words when the site gives no numbers ("Kids and teens"); the range above is behind it. */
  agesNote: string | null;
  level: 'rec' | 'club' | null;
  serves: string | null;
  price: number | null;
  priceUnit: string | null;
  description: string | null;
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const age = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 18 ? v : null);

/**
 * Validates one club the AI reported. Rejects anything without the provider's
 * own website, or whose facts came from a page that isn't on that site.
 */
export function cleanClub(raw: unknown, area: DiscoveryArea, today = new Date().toISOString().slice(0, 10)): FoundClub | { skip: string } {
  if (!raw || typeof raw !== 'object') return { skip: 'not an object' };
  const r = raw as Record<string, unknown>;
  const organization = str(r.organization, 120);
  if (!organization) return { skip: 'no organization name' };
  const website = str(r.website, 500);
  if (!website || !isOwnSite(website)) return { skip: `${organization}: no own website` };
  const sourceUrl = str(r.source_url, 500) ?? website;
  if (!isOwnSite(sourceUrl) || siteKey(sourceUrl)?.split('/')[0] !== siteKey(website)?.split('/')[0]) {
    return { skip: `${organization}: facts not from its own site` };
  }
  let ageMin = age(r.age_min);
  let ageMax = age(r.age_max);
  // "Ages 10–22": we list it for kids, so it reads as 10 and up.
  if (ageMin != null && typeof r.age_max === 'number' && r.age_max > 18) ageMax = 18;
  if (ageMin != null && ageMax != null && ageMin > ageMax) [ageMin, ageMax] = [ageMax, ageMin];
  // No numbers: their words ("kids and teens", "all ages") with a fixed range behind them.
  let agesNote: string | null = null;
  if (ageMin == null && ageMax == null) {
    const w = agesFromWords(r.age_words, today);
    if (w) ({ ageMin, ageMax, note: agesNote } = w);
  }
  // A ZIP from the own site's address wins. Without one, trust the AI's answer
  // unless it's just the area we were searching (its fallback when it doesn't
  // know): then the location is unconfirmed.
  const said = cleanNeighborhood(r.neighborhood);
  const neighborhood = neighborhoodFromAddress(r.address) ?? (said && said !== area.neighborhood ? said : null);
  const price = typeof r.price === 'number' && r.price >= 0 && r.price < 100_000 ? r.price : null;
  const sub = str(r.subcategory, 40);
  return {
    organization,
    subcategory: sub && /^[A-Za-z][A-Za-z &/'’-]*$/.test(sub) ? sub : null,
    title: str(r.program_title, 120) ?? organization,
    website: parseUrl(website)!.toString(),
    sourceUrl: parseUrl(sourceUrl)!.toString(),
    neighborhood,
    ageMin,
    ageMax,
    agesNote,
    level: r.level === 'rec' || r.level === 'club' ? r.level : null,
    serves: str(r.serves, 200),
    price,
    priceUnit: price != null ? str(r.price_unit, 30) : null,
    description: str(r.description, 500),
  };
}

/** Is this club new to Little Sound? (Its site and its name both unknown.) */
export function isNew(c: Pick<FoundClub, 'organization' | 'website'>, known: Known): boolean {
  const k = siteKey(c.website);
  if (k && known.sites.has(k)) return false;
  const n = normName(c.organization);
  return !(n && known.names.has(n));
}

export interface KnownProgram {
  business: string | null;
  title: string | null;
  website: string | null;
}

const GENERIC = new Set(['youth', 'teen', 'kid', 'child', 'children', 'program', 'group', 'the', 'and', 'for', 'of', 'in', 'at', 'seattle', 'age', 'school', 'high', 'middle']);
const words = (s: string | null) =>
  new Set((s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').map((w) => w.replace(/s$/, '')).filter((w) => w.length > 1 && !GENERIC.has(w) && !/^\d+$/.test(w)));
/** How many community programs one organization can have. */
export const MAX_PER_ORG = 4;

/**
 * Community searches: an organization we already list for something else (the
 * city, a Y) can still have a teen center or youth council. New unless it has
 * a program with much the same name, or plenty here already.
 */
export function isNewCommunity(c: Pick<FoundClub, 'organization' | 'website' | 'title'>, listed: KnownProgram[], community: KnownProgram[]): boolean {
  const k = siteKey(c.website);
  const n = normName(c.organization);
  const mine = (r: KnownProgram) => (!!k && siteKey(r.website) === k) || (!!n && normName(r.business) === n);
  if (community.filter(mine).length >= MAX_PER_ORG) return false;
  const t = words(c.title);
  return ![...listed, ...community].filter(mine).some((r) => {
    const o = words(r.title);
    const shared = Array.from(t).filter((w) => o.has(w)).length;
    return !t.size || !o.size || shared / Math.min(t.size, o.size) >= 0.5;
  });
}
