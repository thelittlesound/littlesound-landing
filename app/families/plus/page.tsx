import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { getPlan } from '@/lib/billing-server';
import { getMatchKids } from '@/lib/plus-server';
import PlusClient from './PlusClient';

export const dynamic = 'force-dynamic';

// The upgrade page (approved mockup, artboard 2). Not shown to anyone until
// launch except admins (lib/billing-server.ts); Plus families go back to the dashboard.
export default async function PlusPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/families/login');
  const plan = await getPlan(user.id);
  if (!plan.visible || plan.plus) redirect('/families/dashboard');
  const kids = (await getMatchKids(user.id)).map((k) => k.name).filter(Boolean);
  return <PlusClient kidNames={kids} />;
}
