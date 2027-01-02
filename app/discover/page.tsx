'use client';

// Discover (redesigned 2026-11-17, mockup approved by Evan): a short hero
// with the search box and who you're browsing for, one row of category
// tiles, "What kind?" inside a category, a quiet refine line, and cards that
// all answer the same four things (When, Ages, Where, Cost).

import { useState, useMemo, useEffect, useRef } from 'react';
import staticActivities from '../data/activities.json';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { browsableKids, fitsKid, namedCategories, type MatchKid } from '@/lib/kid-match';
import { CAMP_THEMES, campTheme, themeLabel } from '@/lib/camps';
import { KIND_DEFS, kindsOf, kindLabel, showKinds } from '@/lib/kinds';
import { closeness, isRegion, parse, placeLabel, type Place, type SearchQuery } from '@/lib/search';
import { siteName } from '@/lib/age-words';
import { DISCOVER_KEY, takeDiscoverStart } from '@/lib/analytics';
import { GOALS, picksFor, type Goal } from '@/lib/picks';
import SearchBox from './SearchBox';
import LegalStrip from '../components/LegalStrip';
import { CATEGORY_NAMES, CATEGORY_TINTS } from '@/lib/categories';
import { ICONS } from '@/app/components/LineIcon';
import { COMMUNITY, COMMUNITY_MIN, keepPrivate, visibleCategories } from '@/lib/community';

type Activity = Omit<typeof staticActivities[0], 'price' | 'level' | 'serves' | 'theme' | 'subcategory'> & {
  /** null when the provider doesn't post a fee. */
  price: number | null;
  subcategory?: string | null;
  source?: string;
  /** Team sports: 'rec' (everyone plays, no tryouts) or 'club' (select/club, by tryout). */
  level?: string | null;
  /** Who can join, e.g. a league's boundary. */
  serves?: string | null;
  /** Camps: what it's about (a Discover category or "All-around"). */
  theme?: string | null;
  /** Ages in the provider's words, shown "per <their site>" (2026-12-06). */
  agesNote?: string | null;
  /** Area buckets: the places its site names ("Redmond, Bellevue, Kirkland"). */
  areaNote?: string | null;
};

const LEVELS: { key: 'rec' | 'club'; label: string; short: string }[] = [
  { key: 'rec', label: 'Rec · everyone plays', short: 'Rec' },
  { key: 'club', label: 'Club · tryouts', short: 'Club · tryouts' },
];

// Tiles, biggest first. Each has a thin line icon (24×24 stroke paths).
const CATEGORIES: { name: string; label: string; icon: string }[] = CATEGORY_NAMES.map((name) => ({ name, label: name, icon: ICONS[name] }));
const iconFor = (cat: string) => CATEGORIES.find((c) => c.name === cat)?.icon ?? CATEGORIES[0].icon;
const TINTS = CATEGORY_TINTS;
const CATEGORY_LINES: Record<string, string> = {
  Sports: 'Rec leagues, club teams and clinics.',
  Camps: 'Summer weeks and school-break days, from sailing to science.',
  Swimming: 'From parent-and-tot lessons to year-round club teams.',
  Arts: 'Drawing, clay, crafts and open studios.',
  'Martial Arts': 'Classes for little kickers through teens.',
  Music: 'Lessons, choirs and bands.',
  Outdoor: 'On the water, in the woods and on the farm.',
  Theater: 'Acting, improv, musicals and real shows.',
  Dance: 'Ballet to hip hop, for first-timers and dancers.',
  'Early Childhood': 'Classes for babies, toddlers and preschoolers.',
  Language: 'Weekend schools and classes, for new learners and kids who speak it at home.',
  STEM: 'Coding, robotics, science and chess.',
  Cooking: 'Cooking and baking classes and camps.',
  Academic: 'Tutoring and enrichment.',
  Community: 'Youth groups, mentoring, leadership and places to belong.',
};

const AGE_GROUPS = [
  { label: 'Any age', key: 'All ages', min: 0, max: 18 },
  { label: '2–4', key: '2-4', min: 2, max: 4 },
  { label: '5–7', key: '5-7', min: 5, max: 7 },
  { label: '8–11', key: '8-11', min: 8, max: 11 },
  { label: '12+', key: '12+', min: 12, max: 18 },
];
const SORTS = [
  { key: 'match', label: 'Best match' },
  { key: 'soon', label: 'Dates posted first' },
  { key: 'price', label: 'Price, low to high' },
];

/** A provider listing with no ages on file (the catalog sends agesKnown: false). */
const agesUnknown = (a: Activity) => a.source === 'provider' && (a as { agesKnown?: boolean }).agesKnown === false;

function costText(a: Activity) {
  if (a.price == null) return 'Fees on their site';
  if (a.price === 0) return 'Free';
  return `$${a.price}${a.priceUnit ? ` / ${a.priceUnit}` : ''}`;
}

function ActivityCard({
  a,
  saved,
  onToggleSave,
  dateLine,
  place,
  saveLabel,
  savedLabel,
  why,
}: {
  a: Activity;
  saved: boolean;
  onToggleSave: (a: Activity) => void;
  dateLine?: string;
  place: Place | null;
  saveLabel: string;
  savedLabel: string;
  /** Child-first picks: true reasons it suits this child (lib/picks.ts). */
  why?: string;
}) {
  const kinds = kindsOf(a).slice(0, 3).map((k) => kindLabel(a.category, k));
  const theme = a.category === 'Camps' ? campTheme(a) : null;
  const level = a.level === 'rec' || a.level === 'club' ? LEVELS.find((l) => l.key === a.level)!.label : null;
  const kindLine = [...kinds, theme && theme !== 'All-around' ? theme : null, level].filter(Boolean).join(' · ') || a.category;
  const near = closeness(a.neighborhood, place);
  const where =
    a.neighborhood === 'Citywide'
      ? 'Several locations'
      : place && near.tier !== 0 && near.miles != null
        ? `${a.neighborhood} · about ${Math.max(1, Math.round(near.miles))} mi`
        : a.neighborhood;
  const unknown = agesUnknown(a);
  // Ages in their words are quoted, never turned into a number (approved 2026-12-06).
  const site = siteName(a.website);
  const words = !unknown && a.agesNote ? a.agesNote : null;
  const facts: { k: string; v: string; sub?: string | null; muted?: boolean; warn?: boolean }[] = [
    { k: 'When', v: dateLine || 'Schedule on their site', muted: !dateLine },
    // "5+" when only a lower age is known (stored as 5–18), matching how providers say it.
    {
      k: 'Ages',
      v: unknown ? 'Check their site' : words ? (words === 'All ages' ? words : `“${words}”`) : a.ageMax >= 18 ? (a.ageMin > 0 ? `${a.ageMin}+` : 'All ages') : `${a.ageMin}–${a.ageMax}`,
      sub: words && site ? `per ${site}` : null,
      warn: unknown,
    },
    { k: 'Where', v: where, sub: isRegion(a.neighborhood) || a.neighborhood === 'Citywide' ? a.areaNote : null },
    { k: 'Cost', v: costText(a), muted: a.price == null },
  ];
  return (
    <article className="bg-white rounded-[20px] shadow-[0_4px_20px_rgba(10,74,90,0.07)] p-[18px] flex flex-col gap-3.5">
      <div className="flex gap-3 items-start">
        <div className="shrink-0 w-[46px] h-[46px] rounded-[14px] flex items-center justify-center" style={{ background: TINTS[a.category] ?? '#F3EBDD' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8A6A3E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={iconFor(a.category)} />
          </svg>
        </div>
        <div className="flex flex-col gap-[3px] min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-teal-700">{kindLine}</span>
          <h3 className="font-display text-[21px] font-medium leading-[1.15] text-text-dark">{a.title}</h3>
          <span className="text-[13px] text-text-mid">{a.provider}</span>
        </div>
      </div>
      {why && (
        <p className="text-[13.5px] leading-snug text-text-dark">
          <span className="font-semibold text-teal-800">Why it fits: </span>
          {why}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-3.5 gap-y-2.5 px-3.5 py-3 rounded-[14px] bg-cream-300">
        {facts.map((f) => (
          <div key={f.k} className="flex flex-col gap-0.5 min-w-0">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-text-mid">{f.k}</dt>
            <dd className={`text-[13.5px] leading-snug ${f.warn ? 'text-gold-deep' : f.muted ? 'text-text-mid' : 'text-text-dark'}`}>{f.v}</dd>
            {f.sub && <dd className="text-[12px] leading-snug text-text-mid">{f.sub}</dd>}
          </div>
        ))}
      </dl>
      {a.serves && (
        <p className="text-[12.5px] leading-snug text-text-mid -mt-1">
          <span className="font-semibold text-text-dark">Who can join:</span> {a.serves}
        </p>
      )}
      <div className="flex gap-2 mt-auto">
        <button
          type="button"
          onClick={() => onToggleSave(a)}
          aria-pressed={saved}
          className={`flex-1 min-h-[44px] rounded-full text-[14px] font-semibold border-[1.5px] border-teal-800 transition-colors ${
            saved ? 'bg-teal-800 text-white hover:bg-teal-700' : 'bg-white text-teal-800 hover:bg-cream-500'
          }`}
        >
          {saved ? savedLabel : saveLabel}
        </button>
        <a
          href={a.website}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 min-h-[44px] flex items-center justify-center rounded-full border-[1.5px] border-blue-grey-300 text-[14px] font-medium text-teal-800 hover:border-teal-800 transition-colors"
        >
          Their site
        </a>
      </div>
    </article>
  );
}

export default function Discover() {
  const [category, setCategory] = useState('All');
  const [kind, setKind] = useState<string | null>(null);
  const [theme, setTheme] = useState('All');
  const [level, setLevel] = useState<'All' | 'rec' | 'club'>('All');
  const [ageGroup, setAgeGroup] = useState(AGE_GROUPS[0]);
  const [sort, setSort] = useState('match');
  // What the search box understood (shown as removable chips).
  const [act, setAct] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [showFar, setShowFar] = useState(false);
  const [ageExact, setAgeExact] = useState<number | null>(null);
  const [free, setFree] = useState(false);
  const [under, setUnder] = useState<number | null>(null);
  const [text, setText] = useState<string | null>(null);

  const [providerActivities, setProviderActivities] = useState<Activity[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [profileArea, setProfileArea] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  // Browsing for one child: their age and interests filter the results, and
  // what's saved remembers them (so its sessions land on their calendar).
  const [kids, setKids] = useState<MatchKid[]>([]);
  const [forKidId, setForKidId] = useState<string | null>(null);
  const [useInterests, setUseInterests] = useState(true);
  // Child-first picks: what the parent is looking for right now.
  const [goal, setGoal] = useState<Goal>('team');
  const [savedFor, setSavedFor] = useState<Record<string, string | null>>({});
  const forKid = useMemo(() => kids.find((k) => k.id === forKidId) ?? null, [kids, forKidId]);
  const [saveNote, setSaveNote] = useState<{ ok: boolean; text: string } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function showSaveNote(ok: boolean, msg: string) {
    if (noteTimer.current) clearTimeout(noteTimer.current);
    setSaveNote({ ok, text: msg });
    noteTimer.current = setTimeout(() => setSaveNote(null), ok ? 6000 : 8000);
  }
  const [claimedSeedIds, setClaimedSeedIds] = useState<Set<string>>(new Set());
  const [dateLines, setDateLines] = useState<Record<string, string>>({});
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);

  // A slim bar pins to the top once the hero scrolls away.
  const heroRef = useRef<HTMLElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [heroGone, setHeroGone] = useState(false);
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setHeroGone(!e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Seed listings a provider has claimed are dropped from the static set: the
  // provider's own copy (same id) comes through providerActivities instead.
  const activities = useMemo<Activity[]>(() => {
    const seeds = (staticActivities as Activity[]).filter((a) => !claimedSeedIds.has(a.id));
    return [...seeds, ...providerActivities];
  }, [providerActivities, claimedSeedIds]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('category');
    if (cat && CATEGORY_NAMES.includes(cat)) setCategory(cat);
    const th = params.get('theme');
    if (cat === 'Camps' && th && (CAMP_THEMES as readonly string[]).includes(th)) setTheme(th);
    // for, age and q never stay in the address (lib/analytics.ts).
    const start = takeDiscoverStart();
    const forId = start.for;
    if (forId) setForKidId(forId);
    const age = start.age;
    if (age) {
      // Homepage links use an en dash (2–4); keys use a hyphen.
      const normalized = age.replace('–', '-');
      const group = AGE_GROUPS.find((g) => g.key === normalized);
      if (group) setAgeGroup(group);
    }
    const q = start.q;
    if (q) setPendingQuery(q);
  }, []);

  useEffect(() => {
    fetch('/api/activities')
      .then((r) => r.json())
      .then((data) => {
        if (data.activities) setProviderActivities(data.activities);
        if (Array.isArray(data.claimedSeedIds)) setClaimedSeedIds(new Set(data.claimedSeedIds));
        if (data.dateLines && typeof data.dateLines === 'object') setDateLines(data.dateLines);
      })
      .catch(() => {}); // Static data still shows.
  }, []);

  // Who's signed in, their kids and neighborhood, and what they've saved.
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    supabase.auth.getUser().then(({ data: { user } }: { data: { user: { id: string } | null } }) => {
      if (!user) return;
      setUserId(user.id);
      supabase
        .from('profiles')
        .select('kids, neighborhood')
        .eq('id', user.id)
        .maybeSingle()
        .then(({ data }: { data: { kids: unknown; neighborhood: string | null } | null }) => {
          setKids(browsableKids(data?.kids));
          if (data?.neighborhood && data.neighborhood !== 'Citywide') setProfileArea(data.neighborhood);
        });
      const useRows = (rows: { activity_id: string; kid_id?: string | null }[] | null) => {
        if (!rows) return;
        setSavedIds(new Set(rows.map((r) => r.activity_id)));
        setSavedFor(Object.fromEntries(rows.map((r) => [r.activity_id, r.kid_id ?? null])));
      };
      supabase
        .from('saved_activities')
        .select('activity_id, kid_id')
        .eq('user_id', user.id)
        .then(({ data, error }: { data: { activity_id: string; kid_id: string | null }[] | null; error: { message?: string } | null }) => {
          // Before the kid_id column exists (supabase/saved-activities.sql not re-run yet).
          if (error) {
            supabase
              .from('saved_activities')
              .select('activity_id')
              .eq('user_id', user.id)
              .then(({ data: d }: { data: { activity_id: string }[] | null }) => useRows(d));
          } else useRows(data);
        });
    });
  }, []);

  // ?q= runs once the kids are known (so "choir for Ella" can pick Ella).
  useEffect(() => {
    if (pendingQuery == null) return;
    applySearch(parse(pendingQuery, kids));
    setPendingQuery(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuery, kids]);

  const communityCount = useMemo(() => activities.filter((a) => a.category === COMMUNITY).length, [activities]);
  const communityOpen = communityCount >= COMMUNITY_MIN;

  function chooseCategory(c: string) {
    setCategory(c);
    setKind(null);
    setTheme('All');
    setLevel('All');
    setAct(null);
    setText(null);
    const url = new URL(window.location.href);
    if (c === 'All') url.searchParams.delete('category');
    else url.searchParams.set('category', c);
    url.searchParams.delete('theme');
    window.history.replaceState(null, '', url.toString());
  }

  function chooseKid(id: string | null) {
    setForKidId(id);
    setUseInterests(true);
    setAgeExact(null);
    setAgeGroup(AGE_GROUPS[0]);
  }

  // A refresh, or coming back from a provider's site, keeps the child and age.
  // Kept in this tab, not in the address, so Google never sees them.
  useEffect(() => {
    try {
      const keep = { ...(forKidId ? { for: forKidId } : {}), ...(ageGroup !== AGE_GROUPS[0] ? { age: ageGroup.key } : {}) };
      sessionStorage.setItem(DISCOVER_KEY, JSON.stringify(keep));
    } catch {}
  }, [forKidId, ageGroup]);

  function applySearch(asked: SearchQuery) {
    // Community's tile isn't out yet: search the words instead of opening a nearly empty category.
    const q = asked.cat === COMMUNITY && !communityOpen ? { ...asked, cat: undefined, text: asked.words } : asked;
    if (q.cat) {
      setCategory(q.cat);
      setKind(q.kind ?? null);
      setTheme(q.theme ?? 'All');
      setLevel('All');
      setAct(q.act ?? null);
      setText(null);
    }
    if (q.place) { setPlace(q.place); setShowFar(false); }
    if (q.age != null) { setAgeExact(q.age); setForKidId(null); }
    if (q.kidId) { setForKidId(q.kidId); setAgeExact(null); }
    if (q.free) setFree(true);
    if (q.under) setUnder(q.under);
    if (q.text) {
      setText(q.text);
      setCategory('All');
      setKind(null);
      setTheme('All');
      setAct(null);
    }
  }

  function clearSearch() {
    setAct(null);
    setKind(null);
    setTheme('All');
    setPlace(null);
    setShowFar(false);
    setAgeExact(null);
    setFree(false);
    setUnder(null);
    setText(null);
  }

  // On a phone the tiles scroll sideways: keep the chosen one in view.
  const railRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const rail = railRef.current;
    const el = rail?.querySelector('[aria-pressed="true"]') as HTMLElement | null;
    if (!rail || !el) return;
    // Scroll the rail sideways only (never the page).
    const r = rail.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    if (e.left < r.left || e.right > r.right) rail.scrollBy({ left: e.left - r.left - 16, behavior: 'smooth' });
  }, [category]);

  const kidAge = ageExact ?? forKid?.age ?? null;
  const ageFits = (a: Activity) =>
    kidAge != null ? agesUnknown(a) || (a.ageMin <= kidAge && kidAge <= a.ageMax) : a.ageMax >= ageGroup.min && a.ageMin <= ageGroup.max;
  const textFits = (a: Activity) => {
    if (!text) return true;
    const hay = `${a.title} ${a.provider} ${a.neighborhood} ${a.description ?? ''}`.toLowerCase();
    return text.split(' ').every((w) => hay.includes(w));
  };
  // Everything except the category, kind, theme and level.
  // ignoreInterests: category tile counts show what each tile OPENS, and a
  // child's interests only narrow the "All" view, so they must not zero out
  // other categories' counts (2026-11-20: Swimming showed 0 for Ella).
  const baseFits = (a: Activity, allowFar: boolean, ignoreInterests = false) =>
    ageFits(a) &&
    (!free || a.price === 0) &&
    (!under || (a.price != null && a.price <= under)) &&
    textFits(a) &&
    (allowFar || closeness(a.neighborhood, place).tier !== 3) &&
    // The "All" view for one child is a set of suggestions: groups for a
    // particular community are left out (lib/community.ts). They're in their tile and in search.
    (ignoreInterests || !forKid || category !== 'All' || !!text || !keepPrivate(a)) &&
    // A child's interests only narrow the "All" view.
    (ignoreInterests || !forKid || category !== 'All' || !useInterests || !!text || fitsKid(a, forKid, true));

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of activities) if (baseFits(a, showFar, true)) c[a.category] = (c[a.category] ?? 0) + 1;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities, kidAge, ageGroup, free, under, text, place, showFar, forKid, useInterests, category]);

  const inCategory = (a: Activity) =>
    (category === 'All' || a.category === category) &&
    (category !== 'Camps' || theme === 'All' || campTheme(a) === theme) &&
    (level === 'All' || a.level === level);

  const pool = useMemo(
    () => activities.filter((a) => inCategory(a) && baseFits(a, showFar)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activities, category, theme, level, kidAge, ageGroup, free, under, text, place, showFar, forKid, useInterests]
  );

  const kindDef = category !== 'All' ? KIND_DEFS[category] : undefined;
  const categoryTotal = activities.filter((a) => a.category === category).length;
  const withKinds = category !== 'All' && showKinds(category, categoryTotal);
  const kindCounts = useMemo(() => {
    const c: Record<string, number> = {};
    if (!withKinds) return c;
    for (const a of pool) for (const k of kindsOf(a)) c[k] = (c[k] ?? 0) + 1;
    return c;
  }, [pool, withKinds]);

  const results = useMemo(() => {
    const list = pool.filter((a) => !kind || kindsOf(a).includes(kind));
    const sortKey = (a: Activity) => {
      if (sort === 'price') return a.price ?? 1e9;
      if (sort === 'soon') return dateLines[a.id] ? 0 : 1;
      // Confirmed ages first, then their words, then unknown (2026-12-06).
      return agesUnknown(a) ? 2 : a.agesNote ? 1 : 0;
    };
    return list
      .map((a, i) => ({ a, i, near: closeness(a.neighborhood, place) }))
      .sort((x, y) =>
        x.near.tier - y.near.tier ||
        (x.near.miles ?? 0) - (y.near.miles ?? 0) ||
        sortKey(x.a) - sortKey(y.a) ||
        x.i - y.i
      )
      .map((x) => x.a);
  }, [pool, kind, sort, dateLines, place]);

  // Child-first picks use home (profile neighborhood) unless a place was searched.
  const pickPlace: Place | null = place ?? (profileArea ? { area: profileArea, profile: true } : null);
  const kidPicks = useMemo(
    () => (forKid ? picksFor(forKid, goal, activities as any[], { place: pickPlace, dateLines }) : { picks: [], eligible: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [forKid, goal, activities, place, profileArea, dateLines]
  );

  const farCount = useMemo(() => {
    if (!place || showFar) return 0;
    return activities.filter(
      (a) => inCategory(a) && baseFits(a, true) && closeness(a.neighborhood, place).tier === 3 && (!kind || kindsOf(a).includes(kind))
    ).length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activities, place, showFar, category, theme, level, kind, kidAge, ageGroup, free, under, text, forKid, useInterests]);

  // On a subject page (e.g. Outdoor): its camps live under Camps.
  const campsForSubject =
    category === 'All' || category === 'Camps' ? 0 : activities.filter((a) => a.category === 'Camps' && campTheme(a) === category && baseFits(a, showFar)).length;

  const campThemes = useMemo(
    () => (category === 'Camps' ? CAMP_THEMES.filter((t) => activities.some((a) => a.category === 'Camps' && campTheme(a) === t)) : []),
    [activities, category]
  );
  const showLevels = category !== 'All' && activities.some((a) => a.category === category && (a.level === 'rec' || a.level === 'club'));

  const chips: { label: string; remove: () => void }[] = [];
  if (act) chips.push({ label: act, remove: () => { setAct(null); setKind(null); setTheme('All'); } });
  if (place) chips.push({ label: placeLabel(place), remove: () => { setPlace(null); setShowFar(false); } });
  if (ageExact != null) chips.push({ label: `Age ${ageExact}`, remove: () => setAgeExact(null) });
  if (free) chips.push({ label: 'Free', remove: () => setFree(false) });
  if (under) chips.push({ label: `Under $${under}`, remove: () => setUnder(null) });
  if (text) chips.push({ label: `“${text}”`, remove: () => setText(null) });

  const kidName = (id: string | null | undefined) => kids.find((k) => k.id === id)?.name ?? null;
  function labelsFor(a: Activity) {
    const who = kidName(savedFor[a.id]);
    return {
      saveLabel: forKid ? `Save for ${forKid.name}` : 'Save',
      savedLabel: who ? `Saved for ${who}` : 'Saved',
    };
  }

  const clearAll = () => {
    chooseKid(null);
    clearSearch();
    chooseCategory('All');
    setAgeGroup(AGE_GROUPS[0]);
    setSort('match');
  };

  // Save / unsave an activity. Optimistic; reverts on error. Writes go straight
  // to Supabase from the browser (anon client); RLS scopes rows to this user.
  async function toggleSave(a: Activity) {
    if (!userId) {
      window.location.href = '/families/login?next=/discover';
      return;
    }
    const supabase = createSupabaseBrowserClient();
    const isSaved = savedIds.has(a.id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.delete(a.id);
      else next.add(a.id);
      return next;
    });
    const revert = () =>
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(a.id);
        else next.delete(a.id);
        return next;
      });

    if (isSaved) {
      const { error } = await supabase.from('saved_activities').delete().eq('user_id', userId).eq('activity_id', a.id);
      if (error) {
        revert();
        showSaveNote(false, 'Couldn’t remove it. Please try again.');
      } else setSaveNote(null);
    } else {
      const row: Record<string, unknown> = {
        user_id: userId,
        activity_id: a.id,
        title: a.title,
        provider: a.provider,
        category: a.category,
        neighborhood: a.neighborhood,
        age_min: a.ageMin,
        age_max: a.ageMax,
        price: a.price,
        price_unit: a.priceUnit,
        website: a.website,
      };
      if (forKid) row.kid_id = forKid.id;
      const save = (r: Record<string, unknown>) =>
        supabase.from('saved_activities').upsert(r, { onConflict: 'user_id,activity_id', ignoreDuplicates: true });
      let { error } = await save(row);
      if (error && row.kid_id && /kid_id/.test(error.message ?? '')) {
        delete row.kid_id;
        ({ error } = await save(row));
      }
      if (error) {
        revert();
        showSaveNote(false, 'Couldn’t save it. Please try again.');
      } else {
        setSavedFor((prev) => ({ ...prev, [a.id]: (row.kid_id as string | undefined) ?? null }));
        showSaveNote(
          true,
          forKid
            ? `Saved “${a.title}” for ${forKid.name}. Sessions you add from your dashboard go on ${forKid.name}’s calendar.`
            : `Saved “${a.title}”. Open your dashboard to add its dates to your calendar.`
        );
      }
    }
  }

  const catLabel = category === 'All' ? null : CATEGORIES.find((c) => c.name === category)?.label ?? category;
  // Child-first picks own the section heading when a child with an age is chosen.
  const picksMode = !!forKid && forKid.age != null && category === 'All' && !text;
  const goalWord = GOALS.find((g) => g.key === goal)!.label.toLowerCase();
  const nPicks = kidPicks.picks.length;
  const heading = picksMode
    ? nPicks === 0
      ? `No picks for ${forKid!.name} here yet`
      : `Picks for ${forKid!.name}`
    : text
    ? `Results for “${text}”`
    : catLabel
      ? `${catLabel}${forKid ? ` for ${forKid.name}` : ''}`
      : forKid
        ? `Everything for ${forKid.name}`
        : 'Everything for your kids';
  const subline = picksMode
    ? nPicks === 0
      ? `Nothing we know of fits ${goalWord} for a ${forKid!.age}-year-old yet. Try another goal, or browse everything below.`
      : nPicks < 3
        ? `Only ${nPicks} of the ${kidPicks.eligible} programs for a ${forKid!.age}-year-old fit ${goalWord} well. We’d rather show fewer than pad the list.`
        : `From the ${kidPicks.eligible} programs that fit a ${forKid!.age}-year-old${pickPlace ? ` near ${pickPlace.area}` : ''}.`
    : place
    ? `Closest to ${place.area} first, then nearby, then programs with several locations.`
    : category !== 'All'
      ? CATEGORY_LINES[category] ?? ''
      : `${activities.length} camps, classes and teams across Seattle, the Eastside, Shoreline and the south end.`;
  const pickedKind = kind && category !== 'All' ? kindLabel(category, kind) : null;
  // "Ella likes" tiles: only categories the parent named for this child.
  const liked = forKid ? namedCategories(forKid) : new Set<string>();
  const shown = visibleCategories(CATEGORY_NAMES, communityCount, category);
  const tiles = CATEGORIES.filter((c) => shown.includes(c.name));
  const likedTiles = tiles.filter((c) => liked.has(c.name));
  const otherTiles = likedTiles.length ? tiles.filter((c) => !liked.has(c.name)) : tiles;
  const categoryTile = (c: (typeof CATEGORIES)[number], isLiked: boolean) => {
    const on = category === c.name;
    const n = counts[c.name] ?? 0;
    return (
      <button
        key={c.name}
        type="button"
        onClick={() => chooseCategory(on ? 'All' : c.name)}
        aria-pressed={on}
        className={`min-h-[60px] px-3.5 py-2 rounded-[16px] border-[1.5px] flex items-center gap-2.5 text-left transition-colors ${
          on
            ? 'bg-teal-800 border-teal-800 text-white'
            : isLiked
              ? 'bg-cream-300 border-gold text-text-dark hover:border-teal-700'
              : 'bg-white border-cream-700 text-text-dark hover:border-teal-700'
        }`}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={on ? '#F5EFE0' : '#A8865A'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
          <path d={c.icon} />
        </svg>
        <span className="flex flex-col gap-px min-w-0">
          <span className="text-[14px] font-semibold leading-tight">{c.label}</span>
          <span className={`text-[12px] leading-tight ${on ? 'text-teal-100' : 'text-text-mid'}`}>
            {n} {n === 1 ? 'program' : 'programs'}
          </span>
        </span>
      </button>
    );
  };
  const searchSummary = [catLabel, ...chips.map((c) => c.label)].filter(Boolean).join(' · ');

  return (
    <main className="min-h-screen bg-cream-500">

      {saveNote && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-[400px] z-50 rounded-[16px] shadow-[0_12px_32px_rgba(10,74,90,0.25)] px-5 py-4 flex items-start gap-3 ${
            saveNote.ok ? 'bg-teal-800 text-white' : 'bg-error text-white'
          }`}
        >
          <p className="text-[14px] leading-snug flex-1">
            {saveNote.text}
            {saveNote.ok && (
              <>
                {' '}
                <a href="/families/dashboard" className="font-semibold underline whitespace-nowrap">Open dashboard →</a>
              </>
            )}
          </p>
          <button type="button" onClick={() => setSaveNote(null)} aria-label="Dismiss" className="text-white/80 hover:text-white text-[18px] leading-none">×</button>
        </div>
      )}

      {/* Slim bar once the hero has scrolled away */}
      {heroGone && (
        <div className="fixed top-16 left-0 right-0 z-20 bg-teal-800/95 backdrop-blur-sm shadow-[0_4px_16px_rgba(0,0,0,0.12)] px-4 md:px-10">
          <div className="max-w-[1200px] mx-auto min-h-[52px] flex items-center justify-between gap-3">
            <p className="text-[14px] text-white truncate">
              <span className="font-semibold">{results.length}</span> {results.length === 1 ? 'program' : 'programs'}
              {searchSummary ? <span className="text-blue-grey-300"> · {searchSummary}</span> : null}
            </p>
            <button
              type="button"
              onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => searchRef.current?.focus(), 400); }}
              className="shrink-0 min-h-[40px] px-4 rounded-full bg-white text-teal-800 text-[14px] font-semibold"
            >
              Search
            </button>
          </div>
        </div>
      )}

      {/* Hero: who it's for + the search */}
      <section ref={heroRef} className="bg-teal-800 px-4 md:px-10 pt-24 pb-8">
        <div className="max-w-[1200px] mx-auto flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div className="flex flex-col gap-3.5 flex-[1_1_380px] min-w-0">
            <h1 className="font-display font-light text-[clamp(34px,4.4vw,50px)] leading-[1.05] text-white">
              {forKid ? <>What&rsquo;s next for <em className="italic text-gold">{forKid.name}?</em></> : <>Everything for your kids, <em className="italic text-gold">in one place.</em></>}
            </h1>
            {kids.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Browsing for">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-blue-grey-300 mr-1">Browsing for</span>
                  {[null, ...kids].map((k) => {
                    const on = (k?.id ?? null) === (forKid?.id ?? null);
                    return (
                      <button
                        key={k?.id ?? 'everyone'}
                        type="button"
                        onClick={() => chooseKid(k?.id ?? null)}
                        aria-pressed={on}
                        className={`min-h-[40px] px-4 rounded-full text-[14px] font-medium border-[1.5px] transition-colors ${
                          on ? 'bg-white text-teal-800 border-white' : 'bg-transparent text-white border-white/35 hover:border-white'
                        }`}
                      >
                        {k ? `${k.name}${k.age != null ? ` · ${k.age}` : ''}` : 'Everyone'}
                      </button>
                    );
                  })}
                </div>
                {forKid && category === 'All' && !text && (
                  <p className="text-[13px] text-blue-grey-300">
                    {forKid.interests.length > 0 && useInterests ? (
                      <>
                        Matching {forKid.name}&rsquo;s interests{forKid.age != null ? `, age ${forKid.age}` : ''}.{' '}
                        <button type="button" onClick={() => setUseInterests(false)} className="font-semibold text-white underline underline-offset-2">
                          Show everything{forKid.age != null ? ` for age ${forKid.age}` : ''}
                        </button>
                      </>
                    ) : forKid.interests.length > 0 ? (
                      <button type="button" onClick={() => setUseInterests(true)} className="font-semibold text-white underline underline-offset-2">
                        Just {forKid.name}&rsquo;s interests
                      </button>
                    ) : (
                      <a href="/families/account" className="font-semibold text-white underline underline-offset-2">
                        Add {forKid.name}&rsquo;s interests for better matches
                      </a>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="flex-[1_1_400px] max-w-[580px] min-w-0">
            <SearchBox
              activities={activities}
              kids={kids}
              profileArea={profileArea}
              chips={chips}
              onApply={applySearch}
              onClear={clearSearch}
              inputRef={searchRef}
            />
          </div>
        </div>
      </section>

      {/* Category tiles: one row on desktop (2 lines), two rows that swipe on a phone */}
      {/* Category tiles. With a child chosen who has interests: "Ella likes"
          first, then "More for age 10" (approved 2026-11-20, canvas
          https://claude.ai/artifact/X8FuQhq6aoecPA2mkUbDAH, option C). Counts
          everywhere are what the tile opens. */}
      <section className="px-4 md:px-10 pt-5 pb-1 border-b border-cream-700">
        <div className="max-w-[1200px] mx-auto flex flex-col gap-2.5">
          {likedTiles.length > 0 && (
            <>
              <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-text-mid">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#A8865A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" />
                </svg>
                {forKid!.name} likes
              </p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5" role="group" aria-label={`${forKid!.name} likes`}>
                {likedTiles.map((c) => categoryTile(c, true))}
              </div>
              <p className="mt-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-text-mid">
                More {forKid!.age != null ? `for age ${forKid!.age}` : `for ${forKid!.name}`}
              </p>
            </>
          )}
          <div
            ref={railRef}
            className="grid grid-flow-col grid-rows-2 auto-cols-[minmax(160px,1fr)] gap-2.5 overflow-x-auto pb-4 scrollbar-hide"
            role="group"
            aria-label="Category"
          >
            {otherTiles.map((c) => categoryTile(c, false))}
          </div>
        </div>
      </section>

      <section className="px-4 md:px-10 pt-7 pb-16">
        <div className="max-w-[1200px] mx-auto flex flex-col gap-5">

          <div className="flex flex-col gap-1">
            {category !== 'All' && (
              <button type="button" onClick={() => chooseCategory('All')} className="self-start min-h-[32px] text-[13px] font-semibold text-teal-700 hover:text-teal-800">
                ← All categories
              </button>
            )}
            <h2 className="font-display font-normal text-[clamp(32px,3.6vw,42px)] leading-[1.1] text-text-dark">{heading}</h2>
            {subline && <p className="text-[15px] leading-relaxed text-text-mid">{subline}</p>}
          </div>

          {withKinds && kindDef && (
            <div className="flex flex-col gap-2.5">
              <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-text-mid">
                {kindDef.question.replace('{name}', forKid?.name ?? 'your child')}
              </span>
              {kindDef.mode === 'tiles' ? (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
                  {kindDef.kinds.map((k) => {
                    const n = kindCounts[k.key] ?? 0;
                    const on = kind === k.key;
                    return (
                      <button
                        key={k.key}
                        type="button"
                        onClick={() => { setKind(on ? null : k.key); setAct(null); }}
                        aria-pressed={on}
                        className={`min-h-[88px] px-3.5 py-3 rounded-[18px] border-[1.5px] text-left flex flex-col gap-1.5 transition-colors ${
                          on ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 text-text-dark hover:border-teal-700'
                        } ${n === 0 && !on ? 'opacity-60' : ''}`}
                      >
                        <span className="flex justify-between items-baseline gap-2 w-full">
                          <span className="font-display text-[22px] font-medium leading-[1.1]">{k.label}</span>
                          <span className={`shrink-0 text-[13px] font-semibold px-2 py-0.5 rounded-full ${on ? 'bg-white/20 text-white' : 'bg-cream-500 text-teal-800'}`}>{n}</span>
                        </span>
                        <span className={`text-[13px] leading-snug ${on ? 'text-teal-100' : 'text-text-mid'}`}>{k.ex}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide md:flex-wrap">
                  {kindDef.kinds.filter((k) => (kindCounts[k.key] ?? 0) > 0 || kind === k.key).map((k) => {
                    const on = kind === k.key;
                    return (
                      <button
                        key={k.key}
                        type="button"
                        onClick={() => { setKind(on ? null : k.key); setAct(null); }}
                        aria-pressed={on}
                        className={`shrink-0 min-h-[40px] px-4 rounded-full border-[1.5px] text-[14px] font-medium whitespace-nowrap transition-colors ${
                          on ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 text-text-dark hover:border-teal-700'
                        }`}
                      >
                        {k.label} <span className={on ? 'text-white/80' : 'text-text-mid'}>{kindCounts[k.key] ?? 0}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {campThemes.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide md:flex-wrap" role="group" aria-label="Camp theme">
              {['All', ...campThemes].map((t) => {
                const on = theme === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => { setTheme(t); setAct(null); }}
                    aria-pressed={on}
                    className={`shrink-0 min-h-[40px] px-4 rounded-full border-[1.5px] text-[14px] font-medium whitespace-nowrap transition-colors ${
                      on ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 text-text-dark hover:border-teal-700'
                    }`}
                  >
                    {t === 'All' ? 'Any theme' : themeLabel(t)}
                  </button>
                );
              })}
            </div>
          )}

          {campsForSubject > 0 && (
            <button
              type="button"
              onClick={() => { const c = category; chooseCategory('Camps'); setTheme(c); }}
              className="self-start min-h-[44px] px-4 rounded-full bg-gold/20 text-[13px] font-semibold text-gold-deep hover:bg-gold/30 transition-colors"
            >
              {campsForSubject} {category === 'STEM' ? 'STEM' : category.toLowerCase()} {campsForSubject === 1 ? 'camp is' : 'camps are'} under Camps: see {campsForSubject === 1 ? 'it' : 'them'} →
            </button>
          )}

          {/* Child-first picks (lib/picks.ts): a few good picks for the chosen child, then everything below. */}
          {forKid && category === 'All' && !text && (
            forKid.age == null ? (
              <p className="text-[14px] text-text-mid">
                Add {forKid.name}&rsquo;s age on <a href="/families/dashboard" className="font-semibold text-teal-700 underline underline-offset-2">your dashboard</a> to see picks made for {forKid.name}.
              </p>
            ) : (
              <section aria-label={`Picks for ${forKid.name}`} className="flex flex-col gap-4 pb-2">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Looking for">
                    {GOALS.map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => setGoal(g.key)}
                        aria-pressed={goal === g.key}
                        className={`min-h-[40px] px-4 rounded-full border-[1.5px] text-[14px] font-medium whitespace-nowrap transition-colors ${
                          goal === g.key ? 'bg-teal-800 border-teal-800 text-white' : 'bg-white border-cream-700 text-text-dark hover:border-teal-700'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                {kidPicks.picks.length > 0 && (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
                    {kidPicks.picks.map((p) => (
                      <ActivityCard
                        key={`pick-${p.a.id}`}
                        a={p.a}
                        why={p.why}
                        saved={savedIds.has(p.a.id)}
                        onToggleSave={toggleSave}
                        dateLine={dateLines[p.a.id]}
                        place={place}
                        {...labelsFor(p.a)}
                      />
                    ))}
                  </div>
                )}
                <div className="flex flex-col gap-1 pt-4">
                  <h2 className="font-display text-[clamp(24px,2.6vw,28px)] font-light text-text-dark">Everything for {forKid.name}</h2>
                  <p className="text-[14px] text-text-mid">{`Programs that fit ${forKid.name}’s age${forKid.interests.length > 0 && useInterests ? ' and interests' : ''}${place ? `, closest to ${place.area} first` : ''}.`}</p>
                </div>
              </section>
            )
          )}

          {/* Refine: count, age, level, sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-cream-700">
            <p className="text-[15px] text-text-dark">
              <span className="font-semibold text-text-dark">{results.length}</span> {results.length === 1 ? 'program' : 'programs'}
              {pickedKind ? ` · ${pickedKind}` : ''}
              {forKid ? ` for ${forKid.name}` : ageExact != null ? ` for age ${ageExact}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {kidAge == null && (
                <div className="flex gap-1 p-1 rounded-full bg-white border border-cream-700" role="group" aria-label="Age">
                  {AGE_GROUPS.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => setAgeGroup(g)}
                      aria-pressed={ageGroup.key === g.key}
                      className={`min-h-[34px] px-3 rounded-full text-[13px] font-medium transition-colors ${
                        ageGroup.key === g.key ? 'bg-teal-800 text-white' : 'text-text-dark hover:bg-cream-500'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              )}
              {showLevels && (
                <div className="flex gap-1 p-1 rounded-full bg-white border border-cream-700" role="group" aria-label="Level">
                  {([{ key: 'All', short: 'Any level' }, ...LEVELS] as { key: 'All' | 'rec' | 'club'; short: string }[]).map((l) => (
                    <button
                      key={l.key}
                      type="button"
                      onClick={() => setLevel(l.key)}
                      aria-pressed={level === l.key}
                      className={`min-h-[34px] px-3 rounded-full text-[13px] font-medium transition-colors ${
                        level === l.key ? 'bg-teal-800 text-white' : 'text-text-dark hover:bg-cream-500'
                      }`}
                    >
                      {l.short}
                    </button>
                  ))}
                </div>
              )}
              <label htmlFor="ls-sort" className="text-[13px] text-text-mid">Sort</label>
              <select
                id="ls-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="min-h-[40px] px-3.5 rounded-full border border-cream-700 bg-white text-[14px] text-text-dark cursor-pointer"
              >
                {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
          </div>

          {results.length === 0 ? (
            <div className="text-center py-14 px-6 rounded-[20px] bg-white">
              <p className="font-display text-[28px] text-text-dark mb-2">Nothing fits all of that yet.</p>
              <p className="text-[15px] text-text-mid mb-6">
                {chips.length ? 'Remove a chip under the search box to widen it, or start over.' : 'We keep adding providers across Seattle.'}
              </p>
              <button type="button" onClick={clearAll} className="min-h-[44px] px-6 rounded-full bg-teal-800 text-white text-[14px] font-semibold hover:bg-teal-700 transition-colors">
                Start over
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
              {results.map((a) => (
                <ActivityCard
                  key={a.id}
                  a={a}
                  saved={savedIds.has(a.id)}
                  onToggleSave={toggleSave}
                  dateLine={dateLines[a.id]}
                  place={place}
                  {...labelsFor(a)}
                />
              ))}
            </div>
          )}

          {farCount > 0 && (
            <button
              type="button"
              onClick={() => setShowFar(true)}
              className="self-center min-h-[48px] px-6 rounded-full border-[1.5px] border-teal-800 text-[15px] font-semibold text-teal-800 hover:bg-white transition-colors"
            >
              Show {farCount} farther away
            </button>
          )}
        </div>
      </section>

      {/* Provider CTA */}
      <section className="bg-teal-800 px-6 md:px-10 lg:px-16 py-16">
        <div className="max-w-[720px] mx-auto text-center">
          <h2 className="font-display text-[clamp(28px,3.5vw,40px)] font-light text-white mb-4">
            Run a camp or class in Seattle?
          </h2>
          <p className="text-[16px] text-teal-100 leading-relaxed mb-8">
            Families are searching for what you offer. Get your listing featured on Little Sound.
          </p>
          <a
            href="/providers/signup"
            className="inline-block px-8 py-4 rounded-full bg-gold text-text-dark text-[15px] font-semibold hover:bg-gold-dark hover:text-white transition-colors"
          >
            List your activity
          </a>
          <p className="text-[14px] text-teal-100/80 mt-6">
            Already listed?{' '}
            <a href="/providers/claim" className="text-white font-semibold underline underline-offset-2 hover:text-gold">
              Claim your listing →
            </a>
          </p>
        </div>
      </section>

      <LegalStrip dark />
    </main>
  );
}
