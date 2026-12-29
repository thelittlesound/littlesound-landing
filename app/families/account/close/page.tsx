import { getPlan } from '@/lib/billing-server';
import { loadFamily } from '../load';
import CloseForm from './CloseForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Close or erase | Little Sound' };

export default async function ClosePage() {
  const { userId, email } = await loadFamily();
  const plan = await getPlan(userId);
  return <CloseForm email={email} paying={plan.plus && !plan.tester} />;
}
