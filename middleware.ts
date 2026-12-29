import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { safeNext } from '@/lib/safe-next';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Two portals share the same shape: some routes need a signed-in user,
// some routes (login/signup) should bounce a signed-in user straight to
// their dashboard instead.
const PORTALS = [
  {
    protectedRoutes: ['/families/dashboard', '/families/plus', '/families/signups', '/families/budget', '/families/account', '/families/closed'],
    authRoutes: ['/families/login', '/families/signup'],
    loginPath: '/families/login',
    dashboardPath: '/families/dashboard',
  },
  {
    protectedRoutes: ['/providers/dashboard', '/providers/listings', '/providers/claim', '/providers/payouts'],
    authRoutes: ['/providers/login', '/providers/signup'],
    loginPath: '/providers/login',
    dashboardPath: '/providers/dashboard',
  },
];

// ── Site-wide password gate ─────────────────────────────────────────────────
// We're still building — real family/provider signups aren't live yet, so
// there's no funnel to protect by staying public. This gates the entire site
// behind a shared password until we're ready to launch publicly. Set
// SITE_ACCESS_PASSWORD in Vercel env vars; if it's unset in production, the
// site fails CLOSED (blocks everyone, including us) rather than leaking open.
const SITE_PASSWORD =
  process.env.SITE_ACCESS_PASSWORD ??
  (process.env.NODE_ENV !== 'production' ? 'dev-preview' : undefined);

const GATE_COOKIE = 'ls_site_access';
// /api/cron: Vercel's scheduled jobs can't type the site password. Each cron
// route checks its own CRON_SECRET instead (see app/api/cron/*).
// /api/calendar: calendar apps fetch a family's feed with only the long
// random token in the link. /api/families/alerts/unsubscribe: the signed
// one-click link in alert emails must work from any device.
// /api/stripe/webhook: Stripe can't type the password; the route checks
// Stripe's signature instead.
// /auth/confirm: account email links (confirm, reset password) carry a one-time
// token in the query, which the gate would drop; the page it opens is gated.
// /api/families/news/unsubscribe: signed link, like the alerts one.
// /api/brevo/webhook: Brevo can't type the password; the route checks a key.
// /privacy, /terms: anyone can read these before they join or share anything.
// The logo is the only picture on them.
const GATE_EXEMPT_PATHS = ['/unlock', '/api/site-gate', '/api/cron', '/api/calendar', '/api/families/alerts/unsubscribe', '/api/families/news/unsubscribe', '/api/stripe/webhook', '/api/brevo/webhook', '/auth/confirm', '/privacy', '/terms', '/images/logo-waves.svg'];

// Family routes that still work while an account is closed: coming back or
// erasing, signing up, and the signed unsubscribe links in emails.
const OPEN_WHILE_CLOSED = ['/families/closed', '/api/families/account', '/api/families/signup', '/api/families/alerts/unsubscribe', '/api/families/news/unsubscribe'];

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isGateExempt = GATE_EXEMPT_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!isGateExempt) {
    const cookie = request.cookies.get(GATE_COOKIE)?.value;
    if (!SITE_PASSWORD || cookie !== SITE_PASSWORD) {
      const url = new URL('/unlock', request.url);
      url.searchParams.set('next', path);
      return NextResponse.redirect(url);
    }
  }

  // ── Family auth session refresh + route protection ─────────────────────────
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refreshes the session cookie if it's expired. Required for Server
  // Components to reliably read an authenticated user.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // A closed family account (supabase/account-changes.sql) is off everywhere:
  // its pages lead to "Welcome back" and its APIs refuse. Provider and admin
  // pages on the same login are not affected.
  const familyApi = path.startsWith('/api/families/');
  const familyPage = PORTALS[0].protectedRoutes.some((r) => path === r || path.startsWith(`${r}/`));
  if (user && (familyApi || familyPage) && !OPEN_WHILE_CLOSED.includes(path)) {
    const { data: closure } = await supabaseAdmin.from('account_closures').select('user_id').eq('user_id', user.id).maybeSingle();
    if (closure) {
      return familyApi
        ? NextResponse.json({ error: 'This account is closed. Sign in again to bring it back.' }, { status: 403 })
        : NextResponse.redirect(new URL('/families/closed', request.url));
    }
  }

  for (const portal of PORTALS) {
    // Whole path segments only: /families/signups is not the /families/signup page.
    const under = (route: string) => path === route || path.startsWith(`${route}/`);
    const isProtected = portal.protectedRoutes.some(under);
    const isAuthRoute = portal.authRoutes.some(under);

    if (isProtected && !user) {
      const redirectUrl = new URL(portal.loginPath, request.url);
      redirectUrl.searchParams.set('next', path);
      return NextResponse.redirect(redirectUrl);
    }

    if (isAuthRoute && user) {
      // Already signed in: honor a same-site ?next= (e.g. a claim link that
      // went through sign-in), otherwise go to the portal's dashboard.
      const dest = safeNext(request.nextUrl.searchParams.get('next'), portal.dashboardPath);
      return NextResponse.redirect(new URL(dest, request.url));
    }
  }

  // ── Admin auth ───────────────────────────────────────────────────────────
  // Membership in admin_users (not just "is logged in") is what makes
  // someone an admin — checked with the service-role client since that
  // table has no client-facing RLS policies at all.
  const isAdminRoute = path === '/admin' || path.startsWith('/admin/');
  const isAdminLoginRoute = path === '/admin/login';

  if (isAdminRoute && !isAdminLoginRoute) {
    if (!user) {
      const redirectUrl = new URL('/admin/login', request.url);
      redirectUrl.searchParams.set('next', path);
      return NextResponse.redirect(redirectUrl);
    }
    const { data: adminRow } = await supabaseAdmin
      .from('admin_users')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();
    if (!adminRow) {
      const redirectUrl = new URL('/admin/login', request.url);
      redirectUrl.searchParams.set('next', path);
      redirectUrl.searchParams.set('error', 'not_admin');
      return NextResponse.redirect(redirectUrl);
    }
  }

  if (isAdminLoginRoute && user) {
    const { data: adminRow } = await supabaseAdmin
      .from('admin_users')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();
    if (adminRow) {
      return NextResponse.redirect(new URL('/admin', request.url));
    }
  }

  return response;
}

export const config = {
  // Runs on everything except Next's internal static/image assets and the
  // favicon, so the gate covers pages, API routes, and the sitemap alike.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
};
