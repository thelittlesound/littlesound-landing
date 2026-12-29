import { loadFamily, loadRemovedKids } from './load';
import AccountClient from './AccountClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Family details | Little Sound' };

export default async function FamilyAccountPage({ searchParams }: { searchParams?: { email?: string } }) {
  const { userId, ...family } = await loadFamily();
  const removed = await loadRemovedKids(userId);
  const emailNote = searchParams?.email === 'done' ? 'done' : searchParams?.email === 'half' ? 'half' : null;
  return <AccountClient family={family} removed={removed} emailNote={emailNote} />;
}
