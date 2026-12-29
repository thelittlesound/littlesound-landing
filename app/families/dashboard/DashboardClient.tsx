'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { CalendarPanel, SessionPicker, type CalendarPick, type CalendarSession } from './CalendarParts';
import FamilyRhythm from './FamilyRhythm';
import { kidColor, kidLabel, type Kid as CalendarKid } from '@/lib/calendar-grid';
import type { DateItem } from '@/lib/activity-dates';

import { normalizeInterests } from '@/lib/categories';
import SavedList from './SavedList';
import PlanPanel, { type PlanSummary } from './PlanPanel';
import CodeBox from './CodeBox';
import { LineIcon } from '@/app/components/LineIcon';

interface Kid {
  age?: number;
  name?: string;
  id?: string; // stable id so calendar items can be assigned to a child
  interests?: string[];
}

export interface Profile {
  first_name: string;
  last_name: string;
  email: string;
  neighborhood: string;
  kids: Kid[];
  preferences: string[];
}

export interface SavedActivity {
  activity_id: string;
  title: string | null;
  provider: string | null;
  category: string | null;
  neighborhood: string | null;
  age_min: number | null;
  age_max: number | null;
  price: number | null;
  price_unit: string | null;
  website: string | null;
  created_at: string;
  /** Saved for this child (Discover's "Browsing for"), if any. */
  kid_id?: string | null;
}

export interface CalendarData {
  /** Hour of day in Seattle when the page was made (for the greeting). */
  hour: number;
  feedUrl: string;
  emailAlerts: boolean;
  /** Tips from Kelly (welcome series, seasonal notes). */
  emailNews: boolean;
  today: string;
  /** Upcoming sessions per saved activity id. */
  sessions: Record<string, CalendarSession[]>;
  /** Upcoming registration windows per saved activity id. */
  registrations: Record<string, DateItem[]>;
  picks: CalendarPick[];
  /** The family's kids with stable ids (for coloring calendar items). */
  kids: CalendarKid[];
  /** "activityId|YYYY-MM-DD" registration openings with "Remind me" on. */
  reminders: string[];
}

export default function DashboardClient({
  profile,
  savedActivities,
  dateLines,
  calendar,
  plan = null,
  codeBox = false,
}: {
  profile: Profile;
  savedActivities: SavedActivity[];
  dateLines: Record<string, string>;
  calendar: CalendarData | null;
  plan?: PlanSummary | null;
  /** "Have a code?" under Your family: families without Plus. */
  codeBox?: boolean;
}) {
  const router = useRouter();

  const [signingOut, setSigningOut] = useState(false);
  const [saved, setSaved] = useState<SavedActivity[]>(savedActivities);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Calendar picks, shared by the month calendar and the activity cards.
  const [picks, setPicks] = useState<CalendarPick[]>(calendar?.picks ?? []);
  const [calBusy, setCalBusy] = useState<string | null>(null);
  const [calError, setCalError] = useState('');
  const [showSync, setShowSync] = useState(false);
  const [reminders, setReminders] = useState<string[]>(calendar?.reminders ?? []);

  // "Switch to the Saturday class": add the new session for the same child, then drop the old one.
  async function switchSession(activityId: string, fromKey: string, toKey: string, kidId: string | null) {
    const added = await pickAction(activityId, toKey, 'add', kidId);
    if (added) await pickAction(activityId, fromKey, 'remove');
  }

  async function setReminder(activityId: string, date: string, on: boolean) {
    const id = `${activityId}|${date}`;
    setCalBusy(`reminder|${id}`);
    setCalError('');
    try {
      const res = await fetch('/api/families/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activityId, date, on }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Could not change the reminder. Please try again.');
      setReminders((prev) => (on ? [...prev.filter((x) => x !== id), id] : prev.filter((x) => x !== id)));
    } catch (e) {
      setCalError(e instanceof Error ? e.message : 'Could not change the reminder. Please try again.');
    } finally {
      setCalBusy(null);
    }
  }

  async function pickAction(activityId: string, key: string, action: 'add' | 'remove' | 'assign', kidId: string | null = null): Promise<boolean> {
    setCalBusy(`${activityId}|${key}`);
    setCalError('');
    try {
      const res = await fetch('/api/families/calendar/picks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activityId, sessionKey: key, action, kidId }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'Something went wrong. Please try again.');
      setPicks((prev) => {
        const rest = prev.filter((p) => !(p.activityId === activityId && p.key === key));
        if (action === 'remove') return rest;
        const existing = prev.find((p) => p.activityId === activityId && p.key === key);
        if (action === 'assign') return existing ? [...rest, { ...existing, kidId }] : prev;
        const session = calendar?.sessions[activityId]?.find((x) => x.key === key);
        return [
          ...rest,
          { activityId, key, status: 'active', changeNote: null, text: session?.text ?? '', kidId, anchor: calendar?.today ?? '' },
        ];
      });
      return true;
    } catch (e) {
      setCalError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      return false;
    } finally {
      setCalBusy(null);
    }
  }

  // The child a saved activity is for, if they're still in the profile.
  function forKidOf(s: SavedActivity): { id: string; label: string } | null {
    const kids = calendar?.kids ?? [];
    const i = s.kid_id ? kids.findIndex((k) => k.id === s.kid_id) : -1;
    return i >= 0 ? { id: kids[i].id, label: kidLabel(kids[i], i) } : null;
  }

  const isProfileEmpty =
    !profile.first_name && !profile.neighborhood && profile.kids.length === 0 && profile.preferences.length === 0;

  async function handleSignOut() {
    setSigningOut(true);
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  async function handleRemoveSaved(activityId: string) {
    setRemovingId(activityId);
    const supabase = createSupabaseBrowserClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setRemovingId(null);
      return;
    }

    const prev = saved;
    setSaved((s) => s.filter((x) => x.activity_id !== activityId)); // optimistic

    const { error } = await supabase
      .from('saved_activities')
      .delete()
      .eq('user_id', user.id)
      .eq('activity_id', activityId);

    setRemovingId(null);

    if (error) {
      setSaved(prev); // revert
      return;
    }
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-cream-500 px-4 py-16 pt-28">
      <div className="max-w-[1080px] mx-auto">

        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 bg-teal-800/[0.08] border border-teal-800/15 rounded-full px-4 py-1.5 mb-4">
              <span className="text-xs font-bold uppercase tracking-widest text-teal-800 whitespace-nowrap">Family Dashboard</span>
            </div>
            {!calendar && (
              <h1 className="font-display text-[clamp(28px,4vw,40px)] font-light leading-[1.1] tracking-tight text-text-dark">
                Hi {profile.first_name || 'there'}<em className="italic text-teal-800">.</em>
              </h1>
            )}
          </div>
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <a
              href="/discover"
              aria-label="Browse activities"
              className="inline-flex items-center justify-center gap-1.5 h-10 min-w-10 rounded-full bg-teal-800 text-white text-[13px] font-semibold px-4 hover:bg-teal-700 transition-colors"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <span className="hidden sm:inline">Browse activities</span>
            </a>
            <a
              href="/families/account"
              aria-label="Family details: edit kids and account details"
              className="inline-flex items-center justify-center gap-1.5 h-10 min-w-10 rounded-full border-[1.5px] border-cream-700 bg-white text-teal-800 text-[13px] font-semibold px-3 sm:px-4 hover:border-teal-700 transition-colors"
            >
              <LineIcon name="people" size={18} color="#A8865A" className="shrink-0" />
              <span>Family details</span>
            </a>
            <button
              onClick={handleSignOut}
              disabled={signingOut}
              className="min-h-10 text-[13px] font-medium text-text-muted hover:text-teal-800 transition-colors whitespace-nowrap"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>

        {isProfileEmpty && (
          <div className="max-w-[760px] mx-auto bg-teal-800/[0.08] border border-teal-800/15 rounded-[16px] px-5 py-4 mb-6">
            <p className="text-[14px] text-teal-800 font-medium">
              <a href="/families/account" className="underline underline-offset-2">Complete your family profile</a> to get activity picks matched to your kids.
            </p>
          </div>
        )}

        {!calendar && plan && <PlanPanel plan={plan} />}

        {/* Family Rhythm */}
        {calendar && (
          <>
            <FamilyRhythm
              firstName={profile.first_name}
              hour={calendar.hour}
              today={calendar.today}
              activities={saved.map((s) => ({
                activityId: s.activity_id,
                title: s.title ?? 'Activity',
                provider: s.provider,
                website: s.website,
                neighborhood: s.neighborhood,
                ageMin: s.age_min,
                ageMax: s.age_max,
                category: s.category,
                forKid: s.kid_id ?? null,
              }))}
              sessions={calendar.sessions}
              registrations={calendar.registrations}
              picks={picks}
              kids={calendar.kids}
              reminders={reminders}
              busy={calBusy}
              onAdd={(a, k, kid) => pickAction(a, k, 'add', kid)}
              onRemove={(a, k) => pickAction(a, k, 'remove')}
              onAssign={(a, k, kid) => pickAction(a, k, 'assign', kid)}
              onSwitch={switchSession}
              onReminder={setReminder}
              afterGreeting={plan ? <PlanPanel plan={plan} /> : null}
            />
            {calError && (
              <p className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-[420px] z-50 rounded-[14px] bg-error text-white text-[14px] px-4 py-3 shadow-lg" role="alert">
                {calError}
              </p>
            )}
          </>
        )}

        {/* Saved activities + your family (approved 2026-11-20, canvas
            https://claude.ai/artifact/EUtavJuUysZ3SSMzXS88Ny). The family
            panel sits beside the list from 1280px (below that it follows the
            list, so rows keep room for their facts). Editing lives on
            /families/account (2026-12-29). */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] items-start gap-6 mt-10">
          <div className="min-w-0">
            <SavedList
              saved={saved}
              kids={calendar?.kids ?? []}
              dateLines={dateLines}
              removingId={removingId}
              onRemove={handleRemoveSaved}
              sessions={(s) =>
                calendar && ((calendar.sessions[s.activity_id] ?? []).length || picks.some((p) => p.activityId === s.activity_id && p.status === 'gone')) ? (
                  <SessionPicker
                    activity={{
                      activityId: s.activity_id,
                      title: s.title ?? 'Activity',
                      provider: s.provider,
                      website: s.website,
                      neighborhood: s.neighborhood,
                    }}
                    sessions={calendar.sessions[s.activity_id] ?? []}
                    picks={picks.filter((p) => p.activityId === s.activity_id)}
                    today={calendar.today}
                    busy={calBusy}
                    kidName={forKidOf(s)?.label}
                    onToggle={(key, isPicked) => pickAction(s.activity_id, key, isPicked ? 'remove' : 'add', isPicked ? null : forKidOf(s)?.id ?? null)}
                  />
                ) : null
              }
            />
          </div>
          <aside className="min-w-0 flex flex-col gap-3">
        {/* Profile card */}
        <div id="family-profile" className="scroll-mt-24 bg-white rounded-[20px] shadow-[0_4px_20px_rgba(10,74,90,0.07)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-[24px] font-normal text-text-dark">
              Family details
            </h2>
            <a
              href="/families/account"
              className="min-h-[44px] inline-flex items-center px-4 rounded-pill border-[1.5px] border-cream-700 bg-white text-[13px] font-semibold text-teal-700 hover:border-teal-700"
            >
              Edit
            </a>
          </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <p className="text-[14px] text-text-dark flex items-center gap-1.5">
                  <LineIcon name="pin" size={16} color="#A8865A" className="shrink-0" />
                  {[[profile.first_name, profile.last_name].filter(Boolean).join(' '), profile.neighborhood].filter(Boolean).join(' · ') || 'Add your name and neighborhood'}
                </p>
                <p className="text-[12.5px] text-text-mid pl-[22px] break-all">{profile.email}</p>
              </div>
              {profile.kids.map((k, i) => {
                const interests = normalizeInterests(k.interests ?? (profile.kids.length === 1 ? profile.preferences : []));
                const color = calendar ? kidColor(calendar.kids, k.id) : '#0D5C6E';
                const name = k.name || `Kid ${i + 1}`;
                return (
                  <div key={k.id ?? i} className="flex gap-2.5 items-start pt-3 border-t border-cream-700">
                    <span className="shrink-0 w-[34px] h-[34px] rounded-full text-white text-[14px] font-semibold inline-flex items-center justify-center" style={{ background: color }}>
                      {name.charAt(0).toUpperCase()}
                    </span>
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <p className="text-[14.5px] font-semibold text-text-dark">
                        {name}
                        {k.age != null && <span className="font-normal text-text-mid"> · {k.age}</span>}
                      </p>
                      {interests.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {interests.map((p) => (
                            <span key={p} className="px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-blue-grey-300/40 text-teal-800">{p}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {profile.kids.length === 0 && <p className="text-[14px] text-text-mid">Add your kids to get picks matched to each of them.</p>}
              {profile.kids.length > 1 && profile.preferences.length > 0 && !profile.kids.some((k) => k.interests?.length) && (
                <p className="text-[12px] text-text-muted">Family interests from signup: {normalizeInterests(profile.preferences).join(', ')}. Tap Edit to choose them for each child.</p>
              )}
              {codeBox && <CodeBox />}
            </div>
        </div>
            {calendar && (
            <div className="bg-white rounded-[16px] shadow-[0_4px_20px_rgba(10,74,90,0.07)] px-4 py-3.5">
              <button
                type="button"
                onClick={() => setShowSync((v) => !v)}
                aria-expanded={showSync}
                className="min-h-[36px] w-full flex items-center gap-2.5 text-left text-[14px] font-semibold text-text-dark hover:text-teal-800"
              >
                <LineIcon name="fresh" size={20} color="#A8865A" className="shrink-0" />
                <span className="flex-1">Sync to your phone &amp; email alerts</span>
                <span className="text-teal-700" aria-hidden="true">{showSync ? '▾' : '▸'}</span>
              </button>
              {showSync && (
                <div className="mt-3">
                  <CalendarPanel feedUrl={calendar.feedUrl} emailAlerts={calendar.emailAlerts} emailNews={calendar.emailNews} />
                </div>
              )}
            </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
