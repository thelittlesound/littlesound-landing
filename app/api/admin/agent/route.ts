import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { allRows } from '@/lib/all-rows';
import { requireAdmin } from '@/lib/admin-auth';
import { getListingsForDates, getDatesByActivity } from '@/lib/activity-dates-server';
import { AGENT, isAgentApproval } from '@/lib/date-agent-logic';
import { AUTO_REVIEWER } from '@/lib/add-suggestion';
import { AUTO_PUBLISH_SWITCH, autoPublishOn } from '@/lib/date-agent';

export const dynamic = 'force-dynamic';

/** How long a listing stays in the "published without asking" list. */
const PUBLISHED_DAYS = 14;

// Everything the Agent tab shows: per-listing status, the review inbox, and
// suggested new listings.
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [catalog, sourcesRes, draftsRes, suggestionsRes, datesRes, autoRes, autoPublish, skippedRes] = await Promise.all([
    getListingsForDates(),
    supabaseAdmin.from('listing_sources').select('activity_id, last_checked_at, last_status, last_message, checked_urls'),
    supabaseAdmin.from('date_drafts').select('*').eq('status', 'pending').order('created_at', { ascending: true }),
    supabaseAdmin.from('suggested_listings').select('*').in('status', ['pending', 'held']).order('created_at', { ascending: true }),
    allRows<{ activity_id: string; approved_by: string | null; approved_at: string; source_url: string | null }>((from, to) =>
      supabaseAdmin.from('activity_dates').select('activity_id, approved_by, approved_at, source_url').order('id').range(from, to)
    ),
    // Added automatically in the last 30 days, for the Undo log (supabase/age-words.sql).
    supabaseAdmin.from('suggested_listings').select('*').eq('status', 'added').eq('auto_added', true).gte('reviewed_at', since).order('reviewed_at', { ascending: false }),
    autoPublishOn(),
    // Skipped by the rules in lib/suggestion-triage.ts in the last 30 days.
    supabaseAdmin.from('suggested_listings').select('*').eq('status', 'dismissed').eq('reviewed_by', AUTO_REVIEWER).gte('reviewed_at', since).order('reviewed_at', { ascending: false }),
  ]);

  const sources = new Map(
    ((sourcesRes.data ?? []) as {
      activity_id: string;
      last_checked_at: string | null;
      last_status: string | null;
      last_message: string | null;
      checked_urls: string[] | null;
    }[]).map((s) => [s.activity_id, s])
  );
  const dateStats = new Map<string, { count: number; byAgent: number }>();
  // Published by the agent alone: tagged exactly "agent" (inbox approvals carry an email too).
  const publishedSince = new Date(Date.now() - PUBLISHED_DAYS * 86_400_000).toISOString();
  const published = new Map<string, { at: string; url: string | null }>();
  for (const r of datesRes.data) {
    if (r.approved_by === AGENT && new Date(r.approved_at).toISOString() >= publishedSince) {
      published.set(r.activity_id, { at: r.approved_at, url: r.source_url });
    }
    const s = dateStats.get(r.activity_id) ?? { count: 0, byAgent: 0 };
    s.count += 1;
    if (isAgentApproval(r.approved_by)) s.byAgent += 1;
    dateStats.set(r.activity_id, s);
  }

  const drafts = (draftsRes.data ?? []) as {
    id: string;
    activity_id: string;
    created_at: string;
    items: unknown[];
    warnings: string[];
    reason: string | null;
    source_urls: string[] | null;
  }[];
  const currentByActivity = await getDatesByActivity(Array.from(new Set([...drafts.map((d) => d.activity_id), ...Array.from(published.keys())])));
  const titleOf = new Map(catalog.map((l) => [l.activityId, l]));

  return NextResponse.json({
    listings: catalog.map((l) => {
      const s = sources.get(l.activityId);
      return {
        activityId: l.activityId,
        title: l.title,
        business: l.business,
        website: l.website,
        lastCheckedAt: s?.last_checked_at ?? null,
        lastStatus: s?.last_status ?? null,
        lastMessage: s?.last_message ?? null,
        checkedUrls: s?.checked_urls ?? [],
        dateCount: dateStats.get(l.activityId)?.count ?? 0,
      };
    }),
    drafts: drafts.map((d) => ({
      id: d.id,
      activityId: d.activity_id,
      title: titleOf.get(d.activity_id)?.title ?? d.activity_id,
      business: titleOf.get(d.activity_id)?.business ?? '',
      createdAt: d.created_at,
      items: d.items,
      warnings: d.warnings ?? [],
      reason: d.reason,
      sourceUrls: d.source_urls ?? [],
      current: currentByActivity.get(d.activity_id) ?? [],
    })),
    autoPublish,
    autoPublished: Array.from(published, ([activityId, p]) => ({
      activityId,
      title: titleOf.get(activityId)?.title ?? activityId,
      business: titleOf.get(activityId)?.business ?? '',
      at: p.at,
      url: p.url,
      items: currentByActivity.get(activityId) ?? [],
    })).sort((a, b) => b.at.localeCompare(a.at)),
    suggestions: suggestionsRes.data ?? [],
    autoAdded: autoRes.error ? [] : autoRes.data ?? [],
    autoSkipped: skippedRes.data ?? [],
    aiConfigured: !!process.env.ANTHROPIC_API_KEY,
    scheduleConfigured: !!process.env.CRON_SECRET,
    jsReader: !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
    tablesMissing: !!(sourcesRes.error || draftsRes.error || suggestionsRes.error),
  });
}

// POST { on }: the "publish without asking" switch.
export async function POST(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (typeof body?.on !== 'boolean') return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  const { error } = await supabaseAdmin
    .from('site_switches')
    .upsert({ name: AUTO_PUBLISH_SWITCH, is_on: body.on, updated_at: new Date().toISOString() }, { onConflict: 'name' });
  if (error) {
    console.error('publish switch save error:', error);
    return NextResponse.json({ error: 'Could not change the switch.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
