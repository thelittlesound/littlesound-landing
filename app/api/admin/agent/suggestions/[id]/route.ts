import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/admin-auth';
import { addSuggestion, undoAutoAdd } from '@/lib/add-suggestion';

// Add a suggested program as a real listing, dismiss it (never suggested
// again), or clear it (removed from the list, but the agent may suggest it
// again — used by "Clear all" to start the suggestions over). "Hold" parks it
// out of the inbox's way until an admin comes back to it ("unhold"); a held
// suggestion can still be added or dismissed. Hold needs supabase/review-inbox.sql.
//
// "Add" creates an approved, unowned `submissions` row (lib/add-suggestion.ts).
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { action, edits } = await request.json().catch(() => ({}));
  if (!['add', 'dismiss', 'clear', 'hold', 'unhold', 'undo', 'unskip'].includes(action)) {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  }

  const { data: s } = await supabaseAdmin.from('suggested_listings').select('*').eq('id', params.id).maybeSingle();
  if (!s) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (action === 'undo') {
    const r = await undoAutoAdd(s, admin.email || 'admin');
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json({ success: true });
  }
  if (action === 'unskip') {
    // Held, not waiting: the rules would only skip it again.
    const { error } = await supabaseAdmin.from('suggested_listings').update({ status: 'held', reviewed_by: null, reviewed_at: null }).eq('id', s.id).eq('status', 'dismissed');
    if (error) return NextResponse.json({ error: 'Could not bring it back.' }, { status: 500 });
    return NextResponse.json({ success: true });
  }
  if (s.status !== 'pending' && s.status !== 'held') return NextResponse.json({ error: `Already ${s.status}.` }, { status: 409 });

  if (action === 'hold' || action === 'unhold') {
    const { error } = await supabaseAdmin
      .from('suggested_listings')
      .update({ status: action === 'hold' ? 'held' : 'pending' })
      .eq('id', s.id)
      .in('status', ['pending', 'held']);
    if (error) {
      return NextResponse.json({ error: 'Hold needs supabase/review-inbox.sql run in Supabase first.' }, { status: 503 });
    }
    return NextResponse.json({ success: true });
  }

  const reviewed = { reviewed_by: admin.email || 'admin', reviewed_at: new Date().toISOString() };

  if (action === 'clear') {
    await supabaseAdmin.from('suggested_listings').delete().eq('id', s.id).in('status', ['pending', 'held']);
    return NextResponse.json({ success: true });
  }

  if (action === 'dismiss') {
    await supabaseAdmin.from('suggested_listings').update({ status: 'dismissed', ...reviewed }).eq('id', s.id);
    return NextResponse.json({ success: true });
  }

  // An admin can correct the neighborhood and ages on the card before adding.
  const e = (edits && typeof edits === 'object' ? edits : {}) as Record<string, unknown>;
  const r = await addSuggestion(s, { edits: e, reviewer: reviewed.reviewed_by });
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ success: true, activityId: r.activityId });
}
