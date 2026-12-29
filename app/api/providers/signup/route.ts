import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { safeNext } from '@/lib/safe-next';
import { isCategory } from '@/lib/categories';
import { esc } from '@/lib/notify';

const BREVO_API_KEY = process.env.BREVO_API_KEY;
const BREVO_API_URL = 'https://api.brevo.com/v3';
const NOTIFY_EMAIL = 'hello@thelittlesound.com';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      firstName,
      lastName,
      email,
      password,
      businessName,
      category,
      website,
      phone,
    }: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      businessName: string;
      category?: string;
      website?: string;
      phone?: string;
    } = body;

    if (!firstName?.trim() || !lastName?.trim()) {
      return NextResponse.json({ error: 'First and last name are required' }, { status: 400 });
    }
    if (!email?.trim() || !/\S+@\S+\.\S+/.test(email)) {
      return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
    }
    if (!password || password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
    }
    if (!businessName?.trim()) {
      return NextResponse.json({ error: 'Business name is required' }, { status: 400 });
    }

    // ── 1. Create the auth account ──────────────────────────────────────────
    // Cookie-aware server client — if the Supabase project has email
    // confirmations disabled, the session lands straight in cookies and the
    // provider goes right into creating their first listing.
    //
    // emailRedirectTo: the confirmation link lands on provider sign-in, carrying
    // `next` (e.g. a claim page) so the provider ends up where they started.
    // Supabase only honors this if the URL matches Authentication → URL
    // Configuration → Redirect URLs; otherwise it falls back to the Site URL.
    const next = safeNext(typeof body.next === 'string' ? body.next : null, null);
    const emailRedirectTo = `${request.nextUrl.origin}/providers/login${
      next ? `?next=${encodeURIComponent(next)}` : ''
    }`;

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { first_name: firstName, last_name: lastName },
        emailRedirectTo,
      },
    });

    if (error) {
      const status = error.status === 422 ? 409 : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    if (!data.user) {
      return NextResponse.json({ error: 'Could not create account' }, { status: 500 });
    }

    // Supabase's anti-enumeration protection: if this email already has an
    // account, signUp() doesn't error — it returns a decoy user object with
    // an id that doesn't actually exist in auth.users, so nothing leaks
    // about whether the email is registered. An empty `identities` array is
    // the documented signal for this. Without this check we'd try to write
    // a provider_profiles row for a fake id and get a foreign-key error.
    if (data.user.identities && data.user.identities.length === 0) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Try signing in instead.' },
        { status: 409 }
      );
    }

    // ── 2. Create the provider profile row ──────────────────────────────────
    const { error: profileError } = await supabaseAdmin.from('provider_profiles').upsert({
      id: data.user.id,
      first_name: firstName,
      last_name: lastName,
      email,
      business_name: businessName,
      category: isCategory(category) ? category : null, // Discover's 14 since 11-20
      website: website || null,
      phone: phone || null,
    });

    if (profileError) {
      console.error('Provider profile upsert error:', profileError);
      // Account exists even if this fails — not worth blocking signup over.
    }

    // ── 3. Add to Brevo provider list ────────────────────────────────────────
    const PROVIDER_LIST_ID = Number(process.env.BREVO_PROVIDER_LIST_ID) || 5;

    if (BREVO_API_KEY) {
      await fetch(`${BREVO_API_URL}/contacts`, {
        method: 'POST',
        headers: {
          'api-key': BREVO_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          attributes: {
            FIRSTNAME: firstName,
            LASTNAME: lastName,
            COMPANY: businessName,
          },
          listIds: [PROVIDER_LIST_ID],
          updateEnabled: true,
        }),
      });

      // ── 4. Notify hello@ ────────────────────────────────────────────────────
      // Everything they typed is escaped (2026-12-24): before, a name with
      // HTML in it would have shown up as HTML in our inbox.
      const htmlContent = `
<div style="font-family:'DM Sans',Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;">
  <h2 style="font-family:Georgia,serif;font-weight:400;color:#0D5C6E;margin:0 0 4px;">New provider account</h2>
  <p style="color:#3A5A6A;font-size:14px;margin:0 0 24px;">Someone just created a provider account on <a href="https://thelittlesound.com/providers/signup" style="color:#1A7A8A;">thelittlesound.com</a></p>
  <table style="width:100%;border-collapse:collapse;background:#F5EFE0;border-radius:12px;overflow:hidden;">
    <tr><td style="padding:8px 12px;font-weight:600;color:#0D5C6E;white-space:nowrap;vertical-align:top;font-size:13px;">Name</td><td style="padding:8px 12px;color:#1C3A4A;font-size:14px;">${esc(firstName)} ${esc(lastName)}</td></tr>
    <tr><td style="padding:8px 12px;font-weight:600;color:#0D5C6E;white-space:nowrap;vertical-align:top;font-size:13px;">Email</td><td style="padding:8px 12px;color:#1C3A4A;font-size:14px;">${esc(email)}</td></tr>
    <tr><td style="padding:8px 12px;font-weight:600;color:#0D5C6E;white-space:nowrap;vertical-align:top;font-size:13px;">Business</td><td style="padding:8px 12px;color:#1C3A4A;font-size:14px;">${esc(businessName)}</td></tr>
    <tr><td style="padding:8px 12px;font-weight:600;color:#0D5C6E;white-space:nowrap;vertical-align:top;font-size:13px;">Category</td><td style="padding:8px 12px;color:#1C3A4A;font-size:14px;">${esc(category) || '—'}</td></tr>
    <tr><td style="padding:8px 12px;font-weight:600;color:#0D5C6E;white-space:nowrap;vertical-align:top;font-size:13px;">Website</td><td style="padding:8px 12px;color:#1C3A4A;font-size:14px;">${esc(website) || '—'}</td></tr>
    <tr><td style="padding:8px 12px;font-weight:600;color:#0D5C6E;white-space:nowrap;vertical-align:top;font-size:13px;">Phone</td><td style="padding:8px 12px;color:#1C3A4A;font-size:14px;">${esc(phone) || '—'}</td></tr>
  </table>
  <p style="font-size:13px;color:#7A9AAA;margin-top:24px;">They'll be prompted to create their first listing next.</p>
</div>`;

      await fetch(`${BREVO_API_URL}/smtp/email`, {
        method: 'POST',
        headers: {
          'api-key': BREVO_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'Little Sound Providers', email: NOTIFY_EMAIL },
          to: [{ email: NOTIFY_EMAIL, name: 'Little Sound Team' }],
          replyTo: { email, name: `${firstName} ${lastName}` },
          subject: `New provider signup: ${businessName.replace(/[\r\n]+/g, ' ')}`,
          htmlContent,
        }),
      });
    }

    return NextResponse.json(
      {
        success: true,
        confirmedImmediately: !!data.session,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Provider signup error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
