import { getPlan } from '@/lib/billing-server';
import { loadFamily } from '../load';
import ChangeClient from './ChangeClient';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Change or cancel | Little Sound' };

export default async function ChangePage() {
  const { userId, kids } = await loadFamily();
  const plan = await getPlan(userId);
  return <ChangeClient kids={kids.map((k) => ({ id: k.id, label: k.label }))} plan={plan.tester ? 'tester' : plan.plus ? 'paying' : 'free'} />;
}
