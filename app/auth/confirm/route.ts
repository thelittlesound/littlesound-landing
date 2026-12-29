import { NextRequest, NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { supabaseAdmin } from '@/lib/supabase';
import { safeNext } from '@/lib/safe-next';
import { sendWelcomeIfFamily } from '@/lib/family-emails-server';
import { grantSiteAccess } from '@/lib/site-gate';

export const dynamic = 'force-dynamic';

// Where every account email link lands (2026-12-24): confirm signup and
// reset password. The Supabase email templates (supabase/email-templates/)
// link here with the one-time token, so families never see a Supabase
// address: we check the token, sign them in, send the welcome email the
// moment a family confirms, and open the right page on thelittlesound.com.
//
// Let past the site password in middleware.ts: the gate keeps only the path,
// so it would drop the token. A valid link also unlocks the site on this
// browser (2026-12-29): only someone who got past the password could sign up
// or ask for a reset, and families often open the email on another device or
// in their mail app's own browser, which would otherwise ask again.

const TYPES: EmailOtpType[] = ['signup', 'email', 'recovery', 'invite', 'magiclink', 'email_change'];

/** `next` from the template: {{ .RedirectTo }} (a full URL on our site) or a path. */
function destination(raw: string | null, request: NextRequest, fallback: string): string {
  if (!raw) return fallback;
  let path: string | null = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      const ours = u.host === request.nextUrl.host || u.hostname === 'thelittlesound.com' || u.hostname.endsWith('.thelittlesound.com');
      path = ours ? `${u.pathname}${u.search}` : null;
    } catch {
      path = null;
    }
  }
  const safe = safeNext(path, fallback);
  // Supabase falls back to the Site URL (the homepage) when it has no
  // redirect for this email: send them to the page that fits instead.
  return safe === '/' ? fallback : safe;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get('token_hash');
  const type = params.get('type') as EmailOtpType | null;
  const isRecovery = type === 'recovery';
  const fallback = isRecovery ? '/families/reset-password' : '/families/dashboard';
  const dest = destination(params.get('next'), request, fallback);
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url));

  const supabase = await createSupabaseServerClient();

  if (tokenHash && type && TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      if ((type === 'signup' || type === 'email') && data.user) {
        await sendWelcomeIfFamily(data.user.id); // never throws; logged so it goes once
      }
      if (type === 'email_change') {
        // Supabase may ask for a click from both the old and the new address.
        // The change is finished once the account shows no pending email.
        const u = data.user;
        const finished = !!u?.email && !u.new_email;
        if (finished) {
          const { error: syncErr } = await supabaseAdmin.from('profiles').update({ email: u!.email }).eq('id', u!.id);
          if (syncErr) console.error('[auth/confirm] profile email sync:', syncErr.message);
        }
        return grantSiteAccess(go(`/families/account?email=${finished ? 'done' : 'half'}`));
      }
      return grantSiteAccess(go(dest));
    }
    console.error('[auth/confirm] verifyOtp failed:', error.message);
  }

  // Used or expired link. A second click on a confirm link lands here too:
  // if they're signed in already, just take them where they were going.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user && !isRecovery) return go(dest);

  const provider = dest.startsWith('/providers');
  if (isRecovery) return go(provider ? '/providers/forgot-password?link=expired' : '/families/forgot-password?link=expired');
  return go(provider ? '/providers/login?link=expired' : '/families/login?link=expired');
}
