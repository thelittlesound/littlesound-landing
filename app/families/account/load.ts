// Server-only: what the family account pages show. Redirects to sign-in when needed.
import { redirect } from 'next/navigation';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getKids } from '@/lib/family-calendar-server';
import { kidColor, kidLabel } from '@/lib/calendar-grid';
import { normalizeInterests } from '@/lib/categories';

export interface AccountKid {
  id: string;
  name: string;
  /** Name, or "Age 5" / "Kid 2" when there's no name. */
  label: string;
  age: number | null;
  interests: string[];
  color: string;
}

export async function loadFamily() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/families/login?next=/families/account');

  // First: gives older profiles' kids stable ids and saves them.
  const kids = await getKids(user.id, true);
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('first_name, last_name, email, neighborhood, kids, preferences')
    .eq('id', user.id)
    .maybeSingle();

  // Sign-in email changed but the profile (which our emails use) didn't follow.
  if (profile && user.email && profile.email !== user.email) {
    await supabaseAdmin.from('profiles').update({ email: user.email }).eq('id', user.id);
  }

  const raw = (Array.isArray(profile?.kids) ? profile!.kids : []) as { id?: string; interests?: string[] }[];
  const accountKids: AccountKid[] = kids.map((k, i) => ({
    id: k.id,
    name: k.name,
    label: kidLabel(k, i),
    age: k.age,
    // Older profiles only have family-wide interests: with one child they're theirs.
    interests: normalizeInterests(raw.find((r) => r.id === k.id)?.interests ?? (kids.length === 1 ? profile?.preferences : [])),
    color: kidColor(kids, k.id),
  }));
  return {
    userId: user.id,
    email: user.email ?? '',
    firstName: (profile?.first_name as string | null) ?? '',
    lastName: (profile?.last_name as string | null) ?? '',
    neighborhood: (profile?.neighborhood as string | null) ?? '',
    kids: accountKids,
  };
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });

const CLEARED: Record<string, string> = { saved: 'Saved activities', summer: 'summer plans', budgets: 'season budgets' };

/** What the family cleared in the last 30 days and can still bring back. */
export async function loadCleared(userId: string): Promise<{ id: string; label: string; until: string }[]> {
  const { data, error } = await supabaseAdmin
    .from('cleared_items')
    .select('id, what, erase_after')
    .eq('user_id', userId)
    .gt('erase_after', new Date().toISOString())
    .order('cleared_at', { ascending: false });
  if (error) return []; // before supabase/account-changes.sql has been run
  return (data ?? []).map((r) => {
    const names = ((r.what as string[]) ?? []).map((w) => CLEARED[w] ?? w);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'Cleared items';
    return { id: r.id as string, label: list.charAt(0).toUpperCase() + list.slice(1), until: day(r.erase_after as string) };
  });
}

/** Children removed in the last 30 days, who can still come back. */
export async function loadRemovedKids(userId: string): Promise<{ id: string; label: string; until: string }[]> {
  const { data, error } = await supabaseAdmin
    .from('removed_kids')
    .select('kid_id, kid, erase_after')
    .eq('user_id', userId)
    .gt('erase_after', new Date().toISOString())
    .order('removed_at', { ascending: false });
  if (error) return []; // before supabase/removed-kids.sql has been run
  return (data ?? []).map((r) => {
    const k = (r.kid ?? {}) as { name?: string; age?: number };
    return { id: r.kid_id as string, label: k.name || (k.age != null ? `Your ${k.age}-year-old` : 'Your child'), until: day(r.erase_after as string) };
  });
}
