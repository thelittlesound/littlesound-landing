import { dayText, testerPlusUntil } from '@/lib/account-server';
import { loadCleared, loadFamily, loadRemovedKids } from './load';
import AccountClient from './AccountClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Family details | Little Sound' };

export default async function FamilyAccountPage({ searchParams }: { searchParams?: { email?: string } }) {
  const { userId, ...family } = await loadFamily();
  const [removed, cleared, plusUntil] = await Promise.all([loadRemovedKids(userId), loadCleared(userId), testerPlusUntil(userId)]);
  const emailNote = searchParams?.email === 'done' ? 'done' : searchParams?.email === 'half' ? 'half' : null;
  return <AccountClient family={family} removed={removed} cleared={cleared} plusUntil={plusUntil ? dayText(plusUntil) : null} emailNote={emailNote} />;
}
