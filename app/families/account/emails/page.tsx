import { supabaseAdmin } from '@/lib/supabase';
import { loadFamily } from '../load';
import EmailsForm from './EmailsForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your emails | Little Sound' };

export default async function EmailsPage() {
  const { userId } = await loadFamily();
  const { data } = await supabaseAdmin.from('profiles').select('email_alerts, email_reminders, email_news').eq('id', userId).maybeSingle();
  return <EmailsForm start={{ alerts: data?.email_alerts !== false, reminders: data?.email_reminders !== false, news: data?.email_news !== false }} />;
}
