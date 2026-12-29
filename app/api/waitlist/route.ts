import { NextResponse } from 'next/server';

// The old email list closed on 2026-12-29: no page used it, and the privacy
// policy says we don't take these sign-ups. Nothing sent here is read or kept.
export async function POST() {
  return NextResponse.json(
    { error: 'This list is closed. Create a free account at https://www.thelittlesound.com/families/signup.' },
    { status: 410 }
  );
}
