import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { normalizeInterests } from '@/lib/categories';
import { PRIVACY_UPDATED, TERMS_UPDATED } from '@/lib/legal';

interface Kid {
  age: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      firstName,
      lastName,
      email,
      password,
      neighborhood,
      kids,
      preferences,
      agreed,
    }: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      neighborhood?: string;
      kids?: Kid[];
      preferences?: string[];
      agreed?: boolean;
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
    if (agreed !== true) {
      return NextResponse.json({ error: 'Please go back and agree to the Terms of Service and Privacy Policy.' }, { status: 400 });
    }

    // ── 1. Create the auth account ──────────────────────────────────────────
    // Uses the cookie-aware server client so that if the Supabase project has
    // email confirmations disabled, the resulting session is written straight
    // to cookies and the family lands in their dashboard already signed in.
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { first_name: firstName, last_name: lastName },
        // The confirm link opens /auth/confirm on our site, which signs them
        // in, sends the welcome email and lands them on their family page.
        // Supabase only honors this if it matches Authentication → URL
        // Configuration → Redirect URLs; otherwise it falls back to the Site
        // URL, and /auth/confirm still sends them to the family page.
        emailRedirectTo: `${request.nextUrl.origin}/families/dashboard`,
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
    // a profiles row for a fake id and get a foreign-key error.
    if (data.user.identities && data.user.identities.length === 0) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Try signing in instead.' },
        { status: 409 }
      );
    }

    // ── 2. Create the family profile row ────────────────────────────────────
    // Uses the service-role client so this succeeds even when email
    // confirmation is required and no session exists yet.
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      id: data.user.id,
      first_name: firstName,
      last_name: lastName,
      email,
      neighborhood: neighborhood || null,
      kids: Array.isArray(kids) ? kids.filter((k) => Number.isFinite(k.age)) : [],
      preferences: normalizeInterests(preferences),
    });

    if (profileError) {
      console.error('Profile upsert error:', profileError);
      // Account exists even if the profile write failed — don't block the
      // family, they can fill it in from the dashboard.
    }

    // Which terms and policy they agreed to, and when. On its own, so a
    // problem here can't lose the family's profile.
    const { error: agreedError } = await supabaseAdmin
      .from('profiles')
      .update({ agreed_at: new Date().toISOString(), agreed_terms: TERMS_UPDATED, agreed_privacy: PRIVACY_UPDATED })
      .eq('id', data.user.id);
    if (agreedError) console.error('Signup agreement not saved (run supabase/signup-agreement.sql):', agreedError.message);

    return NextResponse.json(
      {
        success: true,
        // If Supabase auto-confirmed the account, data.session is set and
        // the browser already has a valid cookie — client can go straight
        // to the dashboard instead of showing a "check your email" screen.
        confirmedImmediately: !!data.session,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Family signup error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
