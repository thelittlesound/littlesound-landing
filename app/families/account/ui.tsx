// Shared look for the family account pages (approved mockup 2026-12-29,
// https://claude.ai/artifact/MVZDYDzcwXXvpzSUpo5w5h).
import type { ReactNode } from 'react';
import { LineIcon } from '@/app/components/LineIcon';

export const INPUT = 'h-12 w-full rounded-[12px] border-2 border-cream-700 px-3.5 text-[16px] font-body text-text-dark bg-white transition-colors focus:outline-none focus:border-teal-800';
export const LABEL = 'flex flex-col gap-1.5 text-[14px] font-medium text-teal-800';
export const PRIMARY = 'min-h-[50px] rounded-pill bg-teal-800 text-white text-[15px] font-semibold px-6 hover:bg-teal-700 transition-colors disabled:opacity-60';
export const OUTLINE = 'min-h-[50px] inline-flex items-center justify-center rounded-pill border-2 border-cream-700 bg-white text-teal-800 text-[15px] font-semibold px-6 hover:border-blue-grey-300 transition-colors';
export const CARD = 'bg-white rounded-[20px] shadow-[0_2px_16px_rgba(10,74,90,0.09)] p-5';

export function Shell({ back, backLabel, title, intro, children }: { back: string; backLabel: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-cream-500 px-4 pb-16 pt-28">
      <div className="max-w-[560px] mx-auto flex flex-col gap-4">
        <a href={back} className="self-start inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold text-teal-800 hover:text-teal-700">
          <span className="inline-flex -scale-x-100"><LineIcon name="go" size={18} color="#A8865A" /></span>
          {backLabel}
        </a>
        <header className="px-1">
          <h1 className="font-display font-light text-[42px] leading-[1.05] text-teal-800 break-words">{title}</h1>
          {intro && <p className="mt-2 text-[15px] leading-relaxed text-text-mid">{intro}</p>}
        </header>
        {children}
      </div>
    </main>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p role="alert" className="text-[14px] text-error-dark bg-error-light rounded-[12px] px-4 py-3">{children}</p>;
}

/** POST json; returns an error message, or null when it worked. */
export async function send(url: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok && !res.redirected) return null;
    const data = await res.json().catch(() => ({}));
    return data.error || 'Something went wrong. Please try again.';
  } catch {
    return 'We couldn’t reach Little Sound. Check your connection and try again.';
  }
}
