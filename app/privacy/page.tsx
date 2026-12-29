import type { CSSProperties } from 'react';
import { PRIVACY_UPDATED } from '@/lib/legal';

// Every sentence here must be true of the site today. If the site starts
// collecting, sharing or keeping something new, change this page first.
// Review and lawyer questions: https://claude.ai/artifact/VvuWu34PBmDRB8UWEaKQgf

const h2: CSSProperties = { fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: '1.25rem', marginTop: '2.5rem', marginBottom: '0.75rem' };
const para: CSSProperties = { marginBottom: '1rem' };
const list: CSSProperties = { paddingLeft: '1.5rem', listStyle: 'disc', marginBottom: '1rem' };
const link: CSSProperties = { color: '#1A7A8A' };

export default function PrivacyPolicy() {
  return (
    <main style={{ maxWidth: '720px', margin: '0 auto', padding: '4rem 1.5rem', fontFamily: "'DM Sans', sans-serif", color: '#1C3A4A', lineHeight: '1.7' }}>
      <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 300, fontSize: '3rem', marginBottom: '0.5rem' }}>Privacy Policy</h1>
      <p style={{ color: '#4F6672', fontSize: '0.875rem', marginBottom: '2rem' }}>Last updated: {PRIVACY_UPDATED}</p>

      <h2 style={h2}>The short version</h2>
      <ul style={list}>
        <li>Little Sound is for parents and other adults. Children don’t have accounts.</li>
        <li>We don’t sell your information or your children’s information.</li>
        <li>We don’t give your family’s details to activity providers.</li>
        <li>You can see, change or erase your family’s information at any time.</li>
      </ul>

      <h2 style={h2}>Who we are</h2>
      <p style={para}>Little Sound is run by its founders, Kelly and Evan Sherman, in Seattle, Washington. “We” and “us” mean Little Sound and its founders. This policy covers thelittlesound.com, our emails, family accounts and provider accounts. Questions go to <a href="mailto:hello@thelittlesound.com" style={link}>hello@thelittlesound.com</a>.</p>

      <h2 style={h2}>Information you give us</h2>
      <ul style={list}>
        <li><strong>Family account:</strong> your first and last name, email address and password. Our account service stores the password in scrambled form, so we can’t read it.</li>
        <li><strong>Your family, if you choose:</strong> your neighborhood and, for each child, a first name or nickname, age and interests. Please don’t give us a child’s last name, birthday, school or health details.</li>
        <li><strong>Your plans:</strong> activities you save, sessions, reminders, summer plans, budget limits and costs you enter.</li>
        <li><strong>Your choices:</strong> email settings, promo codes and membership status, and when you agreed to our terms and this policy.</li>
        <li><strong>Earlier email list:</strong> your email address and the name you gave us. Our website no longer offers this sign-up.</li>
        <li><strong>Messages:</strong> what you write when you contact us or answer our questions.</li>
        <li><strong>Provider account:</strong> your name, email, phone, website, business details, listings, and any listing claim, including your role and message.</li>
      </ul>

      <h2 style={h2}>Information we collect automatically</h2>
      <ul style={list}>
        <li><strong>Technical records:</strong> the companies that run our site receive your IP address, browser type and the pages requested. This keeps the site working and secure.</li>
        <li><strong>Analytics:</strong> Google Analytics runs only on our public pages, such as the homepage and Discover. It’s off on sign-up, sign-in, password and account pages. On public pages it records what you visit, how you use the page, your device and browser type, and your general location. It uses a cookie with a random ID. We don’t send it your name, your email, what you type in search or your children’s details.</li>
        <li><strong>Email activity:</strong> for some emails, we record whether the email was delivered, opened, clicked, bounced or reported as spam. We also keep a record of the alerts we send you.</li>
        <li><strong>Your location, only if you tap “Use my location”:</strong> your browser works out the nearest neighborhood on your own device. We don’t receive or store your exact location.</li>
      </ul>

      <h2 style={h2}>Cookies and similar storage</h2>
      <ul style={list}>
        <li><strong>Needed:</strong> to keep you signed in and remember the site password.</li>
        <li><strong>Preferences:</strong> to remember how you like your dashboard, and which child or age you’re browsing for until you close the tab. These stay in your browser.</li>
        <li><strong>Analytics:</strong> Google Analytics, on public pages only. You can block it in your browser settings or with <a href="https://tools.google.com/dlpage/gaoptout" style={link}>Google’s opt-out tool</a>.</li>
      </ul>
      <p style={para}>We don’t show third-party ads, and Google Analytics’ advertising features are turned off.</p>

      <h2 style={h2}>How we use information</h2>
      <p style={para}>We use it to:</p>
      <ul style={list}>
        <li>create, run and secure accounts</li>
        <li>show activities that fit your children, and build your plans, budgets and calendar</li>
        <li>send the alerts and reminders you choose, and messages about your account</li>
        <li>send tips and news, which you can turn off at any time</li>
        <li>manage memberships and promo codes</li>
        <li>review provider accounts, listings and claims</li>
        <li>answer you, fix problems, and learn what is useful</li>
        <li>prevent misuse and meet legal duties</li>
      </ul>
      <p style={para}>We don’t use your family’s information for advertising. If we want to use it for something new, we’ll tell you first and ask for your consent where the law requires it.</p>

      <h2 style={h2}>How we use AI</h2>
      <p style={para}>We use an AI service to read public program websites and find details such as dates and ages. We don’t send it family account information or children’s details.</p>

      <h2 style={h2}>Who receives information</h2>
      <p style={para}>We share only what these companies need to do their work for us:</p>
      <ul style={list}>
        <li><strong>Supabase (accounts and database):</strong> account, family and plan information.</li>
        <li><strong>Vercel (website hosting):</strong> technical records and information passing through the site.</li>
        <li><strong>Brevo (email):</strong> name, email address, email content and email activity.</li>
        <li><strong>Google (analytics and fonts):</strong> technical and visit information from your browser.</li>
        <li><strong>Stripe (payments, once memberships go on sale):</strong> email, payment details and payment history. We never see full card numbers.</li>
      </ul>
      <p style={para}>We may also share information:</p>
      <ul style={list}>
        <li><strong>When you choose to.</strong> If you turn on the calendar feed, your calendar app receives your plan, including children’s first names or ages. Anyone with the link can see it, so keep it private.</li>
        <li><strong>When the law requires it,</strong> or to protect someone’s safety or rights. We share only what is needed and tell you first when we’re allowed to.</li>
        <li><strong>If the business is sold, merged or moved into a company.</strong> The new owner must honor this policy for information already collected, and we’ll tell you beforehand.</li>
      </ul>
      <p style={para}>We don’t sell personal information or share it for other companies’ marketing. Provider listings, including business contact details, are public. When you follow a link to a provider’s site, that provider’s own policy applies.</p>

      <h2 style={h2}>Children’s information</h2>
      <p style={para}>Little Sound is made for adults. You must be 18 or older to have an account, and we don’t knowingly collect information directly from children.</p>
      <p style={para}>Parents and guardians may choose to add a child’s first name or nickname, age and interests. Please add only children you’re responsible for. We use those details for your suggestions, alerts, plans, budgets and calendar. We don’t show them publicly, give them to providers or use them for ads.</p>
      <p style={para}>You can see, change or remove a child at any time. If you think a child has given us information directly, write to <a href="mailto:hello@thelittlesound.com" style={link}>hello@thelittlesound.com</a> and we’ll delete it promptly.</p>

      <h2 style={h2}>How long we keep information</h2>
      <ul style={list}>
        <li><strong>Family account and plans:</strong> until you erase them or close your account.</li>
        <li><strong>A child you remove, or plans you clear:</strong> 30 days, so you can bring them back, then erased.</li>
        <li><strong>A closed family account:</strong> 30 days, then erased. You can also erase it right away.</li>
        <li><strong>Email activity and alert records:</strong> until your account is erased.</li>
        <li><strong>Earlier email list:</strong> until you ask us to delete it. If you unsubscribe, we keep your address so we know not to email you.</li>
        <li><strong>Provider accounts and claims:</strong> until you ask us to delete them.</li>
        <li><strong>Analytics:</strong> up to 14 months for individual visits. Summary reports may be kept longer.</li>
        <li><strong>Payment records:</strong> as long as tax and payment rules require.</li>
      </ul>
      <p style={para}>Copies in backups and our email company’s records are deleted on those companies’ own schedules.</p>

      <h2 style={h2}>Your choices and rights</h2>
      <p style={para}>Whoever you are and wherever you live, you can ask us to:</p>
      <ul style={list}>
        <li>tell you what information we have and give you a copy</li>
        <li>tell you which companies received it</li>
        <li>correct it</li>
        <li>delete it, and tell the companies working for us to delete it</li>
        <li>stop using it where you gave consent</li>
      </ul>
      <p style={para}>You can do most of this on your Family details page. For anything else, including provider accounts, write to <a href="mailto:hello@thelittlesound.com" style={link}>hello@thelittlesound.com</a>. You don’t need an account to ask, and we may need to confirm it’s you. Every marketing email has an unsubscribe link. We’ll still send messages about your account.</p>
      <p style={para}>We’ll answer within 45 days. If we need up to 45 more, we’ll explain why within the first 45. We won’t treat you differently for asking.</p>
      <p style={para}>If we say no, reply with “Appeal” and we’ll review it and answer in writing within 45 days. You can also complain to the <a href="https://www.atg.wa.gov/file-complaint" style={link}>Washington State Attorney General</a>.</p>

      <h2 style={h2}>How we protect information</h2>
      <p style={para}>We encrypt information in transit and at rest, limit who can see it, and keep each family’s information separate. No system is perfectly secure. If a breach affects your personal information, we’ll tell you as quickly as we can and within the time the law allows, which is 30 days in Washington. We’ll also notify the Attorney General when required.</p>

      <h2 style={h2}>Where information is kept</h2>
      <p style={para}>We’re based in the United States, and Little Sound is meant for families here. Some of the companies that work for us may handle information in other countries.</p>

      <h2 style={h2}>Health information</h2>
      <p style={para}>Washington’s My Health My Data Act protects information that can reveal something about a person’s health. We don’t ask for health information, and we ask you not to add it to your account.</p>
      <ul style={list}>
        <li><strong>What we may hold:</strong> saved activities or searches could suggest something about health, such as saving a program designed for children with disabilities. We don’t use them to draw conclusions about anyone’s health.</li>
        <li><strong>Where it comes from:</strong> you, when you save, plan or search.</li>
        <li><strong>Why we use it:</strong> only to provide what you asked for, such as your saved list, reminders and calendar, and to keep the site working.</li>
        <li><strong>Who receives it:</strong> the companies listed under “Who receives information”, for the work described there. We have no affiliates that receive it.</li>
        <li><strong>What we never do:</strong> sell it, use it for ads or track visits to health care locations.</li>
        <li><strong>Your rights:</strong> you can ask whether we hold it, get a copy, see who received it, withdraw consent or have it deleted. The steps, response times and appeal process are under “Your choices and rights”.</li>
      </ul>
      <p style={para}>We’ll ask for your consent before we collect, use or share health data for anything beyond this.</p>

      <h2 style={h2}>Changes to this policy</h2>
      <p style={para}>We’ll post changes here with a new date. If a change is significant, we’ll email account holders before it takes effect. We won’t use information we already have in a significantly different way without your consent.</p>

      <h2 style={h2}>Contact</h2>
      <p style={para}>Little Sound, Seattle, Washington. Write to <a href="mailto:hello@thelittlesound.com" style={link}>hello@thelittlesound.com</a>.</p>

      <p style={{ marginTop: '4rem', color: '#4F6672', fontSize: '0.875rem' }}>
        © {new Date().getFullYear()} Little Sound. All rights reserved.
      </p>
    </main>
  );
}
