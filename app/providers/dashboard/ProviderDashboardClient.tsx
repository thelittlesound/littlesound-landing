'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { LineIcon } from '@/app/components/LineIcon';
import type { PayoutStage } from '@/lib/payouts';

export interface ProviderProfile {
  first_name: string;
  last_name: string;
  email: string;
  business_name: string;
  category: string;
  website: string;
  phone: string;
}

export interface Listing {
  id: string;
  created_at: string;
  status: 'pending' | 'approved' | 'rejected';
  title: string;
  category: string | null;
  subcategory: string | null;
  age_min: number | null;
  age_max: number | null;
  price: number | null;
  price_unit: string | null;
  neighborhood: string | null;
  admin_notes: string | null;
  reviewed_at: string | null;
  reapproval_needed: boolean | null;
  edited_at: string | null;
  seed_id: string | null; // set when this listing came to you through a claim
}

export interface ClaimRequest {
  id: string;
  created_at: string;
  status: 'pending' | 'rejected';
  business_name: string | null;
  admin_notes: string | null;
  titles: string[];
}

const STATUS_COPY = {
  pending: { label: 'In review', color: 'bg-warning-light text-gold-deep' },
  approved: { label: 'Live on Discover', color: 'bg-success-light text-success-dark' },
  rejected: { label: 'Not approved', color: 'bg-error-light text-error-dark' },
};

export default function ProviderDashboardClient({
  profile,
  listings,
  claims,
  payouts = null,
}: {
  profile: ProviderProfile;
  listings: Listing[];
  claims: ClaimRequest[];
  /** Payout setup, when open to this provider (admin-only until launch). */
  payouts?: { stage: PayoutStage; plan: string | null } | null;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-cream-500 px-4 py-16 pt-28">
      <div className="max-w-[720px] mx-auto">

        {/* Header */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <div className="inline-flex items-center gap-2 bg-teal-800/[0.08] border border-teal-800/15 rounded-full px-4 py-1.5 mb-4">
              <span className="text-xs font-bold uppercase tracking-widest text-teal-800">Provider Dashboard</span>
            </div>
            <h1 className="font-display text-[clamp(28px,4vw,40px)] font-light leading-[1.1] tracking-tight text-text-dark">
              {profile.business_name || 'Your listings'}
            </h1>
            <p className="text-text-mid text-[14px] mt-1">
              {profile.first_name} {profile.last_name} · {profile.email}
            </p>
          </div>
          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="text-[13px] font-medium text-text-muted hover:text-teal-800 transition-colors shrink-0"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>

        {/* Add / claim listing CTAs */}
        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          <Link
            href="/providers/listings/new"
            className="inline-flex items-center justify-center h-12 rounded-full bg-teal-800 text-white font-semibold text-[15px] px-7 hover:bg-teal-700 hover:-translate-y-0.5 transition-all duration-200"
          >
            + List another activity
          </Link>
          <Link
            href="/providers/claim"
            className="inline-flex items-center justify-center h-12 rounded-full border-2 border-cream-700 bg-white text-teal-800 font-semibold text-[15px] px-7 hover:border-blue-grey-300 transition-colors"
          >
            Claim an existing listing
          </Link>
        </div>

        {/* Get paid through Little Sound (Stripe Connect) */}
        {payouts && (
          <a
            href="/providers/payouts"
            className="mb-8 bg-white border border-cream-700 rounded-[20px] p-5 flex gap-3.5 items-center shadow-[0_2px_16px_rgba(10,74,90,0.06)] hover:border-blue-grey-300 transition-colors"
          >
            <span className="w-12 h-12 rounded-pill border border-cream-700 bg-cream-300 flex items-center justify-center shrink-0">
              <LineIcon name="tag" size={24} color="#A8865A" />
            </span>
            <span className="flex flex-col gap-0.5 flex-1 min-w-0">
              <span className="text-[16px] font-semibold text-text-dark">Get paid through Little Sound</span>
              <span className="text-[14px] leading-snug text-text-mid">
                {payouts.stage === 'ready'
                  ? 'Payouts are ready.'
                  : payouts.stage === 'review'
                  ? 'Stripe is checking your details.'
                  : payouts.stage === 'none' && !payouts.plan
                  ? 'Choose a plan and set up payouts. You pay only when a family registers.'
                  : 'Finish your payout details with Stripe.'}
              </span>
            </span>
            <LineIcon name="go" size={22} color="#A8865A" className="shrink-0" />
          </a>
        )}

        {/* Claim requests in review / turned down */}
        {claims.length > 0 && (
          <div className="flex flex-col gap-3 mb-8">
            {claims.map((c) => (
              <div key={c.id} className="bg-white/70 border border-cream-700 rounded-[18px] px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-text-muted mb-0.5">Claim request</p>
                    <p className="text-[15px] font-semibold text-text-dark">{c.business_name ?? 'Listing claim'}</p>
                    <p className="text-[13px] text-text-mid">{c.titles.join(' · ')}</p>
                  </div>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ${
                      c.status === 'pending' ? 'bg-warning-light text-gold-deep' : 'bg-error-light text-error-dark'
                    }`}
                  >
                    {c.status === 'pending' ? 'In review' : 'Not approved'}
                  </span>
                </div>
                {c.status === 'pending' ? (
                  <p className="text-[12px] text-text-muted mt-2">
                    Submitted {new Date(c.created_at).toLocaleDateString()} — we&apos;ll email you once it&apos;s verified.
                  </p>
                ) : (
                  c.admin_notes && (
                    <p className="text-[13px] text-error-dark mt-2">Note from Little Sound: {c.admin_notes}</p>
                  )
                )}
              </div>
            ))}
          </div>
        )}

        {/* Listings */}
        {listings.length === 0 ? (
          <div className="bg-white rounded-[24px] shadow-[0_4px_32px_rgba(10,74,90,0.09)] p-10 text-center">
            <p className="text-text-mid text-[15px] leading-relaxed mb-6">
              You haven&apos;t submitted a listing yet.
            </p>
            <Link
              href="/providers/listings/new"
              className="inline-flex items-center justify-center h-12 rounded-full bg-teal-800 text-white font-semibold text-[15px] px-7 hover:bg-teal-700 transition-colors"
            >
              Create your first listing →
            </Link>
            <p className="text-[13px] text-text-muted mt-5">
              Already on Little Sound?{' '}
              <Link href="/providers/claim" className="text-teal-700 font-medium underline underline-offset-2">
                Claim your listing
              </Link>{' '}
              instead.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {listings.map((listing) => {
              const status = STATUS_COPY[listing.status];
              return (
                <div
                  key={listing.id}
                  className="bg-white rounded-[20px] shadow-[0_2px_16px_rgba(10,74,90,0.06)] p-6"
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h2 className="font-display text-[22px] font-light text-text-dark leading-tight">
                      {listing.title}
                    </h2>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${status.color}`}>
                        {status.label}
                      </span>
                      {listing.status === 'approved' && listing.reapproval_needed && (
                        <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-warning-light text-gold-deep">
                          Changes pending review
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[13px] text-text-muted mb-3">
                    {[listing.category, listing.subcategory].filter(Boolean).join(' › ')}
                    {listing.neighborhood ? ` · ${listing.neighborhood}` : ''}
                    {listing.age_min != null ? ` · Ages ${listing.age_min}–${listing.age_max}` : ''}
                  </p>
                  {listing.price != null && (
                    <p className="text-[14px] text-text-mid mb-2">
                      ${listing.price} / {listing.price_unit}
                    </p>
                  )}
                  {listing.status === 'rejected' && listing.admin_notes && (
                    <div className="bg-error/[0.08] border border-error/20 rounded-[10px] px-4 py-3 mt-3">
                      <p className="text-[12px] font-semibold text-error uppercase tracking-wide mb-1">
                        Note from Little Sound
                      </p>
                      <p className="text-[13px] text-error-dark">{listing.admin_notes}</p>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-cream-700">
                    <p className="text-[12px] text-blue-grey-300">
                      {listing.seed_id ? 'Claimed' : 'Submitted'} {new Date(listing.created_at).toLocaleDateString()}
                      {listing.edited_at ? ` · Edited ${new Date(listing.edited_at).toLocaleDateString()}` : ''}
                      {listing.reviewed_at ? ` · Reviewed ${new Date(listing.reviewed_at).toLocaleDateString()}` : ''}
                    </p>
                    <Link
                      href={`/providers/listings/${listing.id}/edit`}
                      className="text-[13px] font-semibold text-teal-700 hover:text-teal-800 shrink-0"
                    >
                      Edit →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-center text-[13px] text-text-muted mt-8">
          Use “Edit” on any listing to update its details. Need something else — a change to your
          account, or to remove a listing? Email{' '}
          <a href="mailto:hello@thelittlesound.com" className="text-teal-700 underline underline-offset-2">
            hello@thelittlesound.com
          </a>.
        </p>
      </div>
    </main>
  );
}
