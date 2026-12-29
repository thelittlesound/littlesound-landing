// Privacy, Terms and Contact for pages without the full footer: Discover, the
// family pages and the site password page. Mockup approved 2026-12-29:
// https://claude.ai/artifact/2WtiY3B1XCgsN3c7VrABuj
const LINKS = [
  ['Privacy', '/privacy'],
  ['Terms', '/terms'],
  ['Contact', 'mailto:hello@thelittlesound.com'],
];

export default function LegalStrip({ dark = false }: { dark?: boolean }) {
  return (
    <footer
      className={`px-6 pt-3.5 pb-6 flex flex-col items-center gap-0.5 text-[14px] ${
        dark ? 'bg-teal-900 text-blue-grey-300' : 'bg-cream-500 border-t border-cream-700 text-text-mid'
      }`}
    >
      <div className="flex gap-6">
        {LINKS.map(([label, href]) => (
          <a
            key={href}
            href={href}
            className={`min-h-[44px] inline-flex items-center font-medium underline underline-offset-2 ${
              dark ? 'text-white hover:text-gold' : 'text-teal-800 hover:text-teal-700'
            }`}
          >
            {label}
          </a>
        ))}
      </div>
      <span className="text-[13px]">© {new Date().getFullYear()} Little Sound</span>
    </footer>
  );
}
