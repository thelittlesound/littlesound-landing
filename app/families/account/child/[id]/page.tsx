import { redirect } from 'next/navigation';
import { MAX_KIDS } from '@/lib/family-profile';
import { loadFamily } from '../../load';
import ChildForm from './ChildForm';

export const dynamic = 'force-dynamic';

// /families/account/child/<id>, or /child/new to add one.
export default async function ChildPage({ params }: { params: { id: string } }) {
  const { kids } = await loadFamily();
  if (params.id === 'new') {
    if (kids.length >= MAX_KIDS) redirect('/families/account');
    return <ChildForm kid={null} />;
  }
  const kid = kids.find((k) => k.id === params.id);
  if (!kid) redirect('/families/account');
  return <ChildForm kid={kid} />;
}
