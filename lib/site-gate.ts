// The site-wide password gate's cookie (see middleware.ts and
// /api/site-gate). Shared so /auth/confirm can unlock the site too.

import type { NextResponse } from 'next/server';

export const GATE_COOKIE = 'ls_site_access';

export function sitePassword(): string | undefined {
  return process.env.SITE_ACCESS_PASSWORD ?? (process.env.NODE_ENV !== 'production' ? 'dev-preview' : undefined);
}

/** Lets this browser past the password for 30 days, the same as typing it on /unlock. */
export function grantSiteAccess(response: NextResponse): NextResponse {
  const password = sitePassword();
  if (password) {
    response.cookies.set(GATE_COOKIE, password, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: '/',
    });
  }
  return response;
}
