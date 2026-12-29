import { TERMS_UPDATED } from '@/lib/legal';

export default function TermsOfService() {
  return (
    <main style={{ maxWidth: "720px", margin: "0 auto", padding: "4rem 1.5rem", fontFamily: "'DM Sans', sans-serif", color: "#1C3A4A", lineHeight: "1.7" }}>
      <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 300, fontSize: "3rem", marginBottom: "0.5rem" }}>Terms of Service</h1>
      <p style={{ color: "#7A9AAA", fontSize: "0.875rem", marginBottom: "3rem" }}>Last updated: {TERMS_UPDATED}</p>
 
      <p>By creating a family or provider account, or otherwise using our website at thelittlesound.com, you agree to these terms. Please read them — they're short and written in plain English.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Who We Are</h2>
      <p>Little Sound is a family activity discovery and planning platform based in Seattle, Washington.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Accounts and Listings</h2>
      <p>Family and provider accounts are free. Keep your login secure and the information you give us accurate.</p>
      <p>Listings describe programs run by independent providers, with details taken from each provider's own site. Details can change, so confirm dates, ages, and prices with the provider before you sign up. You sign up and pay with the provider directly; Little Sound isn't part of that agreement.</p>
      <p>If you joined our earlier email list, you can leave it at any time by unsubscribing from our emails.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Use of the Site</h2>
      <p>You agree to use thelittlesound.com for lawful purposes only. You may not:</p>
      <ul style={{ paddingLeft: "1.5rem" }}>
        <li>Use the site in any way that could damage or overburden it</li>
        <li>Attempt to gain unauthorized access to any part of the site, including family or provider accounts that aren't yours</li>
        <li>Use automated tools, bots, or scrapers to collect, copy, or index data or content from the site</li>
        <li>Use any content, data, or listings from this site to train, fine-tune, or evaluate an artificial intelligence or machine learning model</li>
      </ul>

      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Intellectual Property</h2>
      <p>All content on this site — including the Little Sound name, logo, copy, design, provider listings, and underlying data — is owned by Little Sound (or licensed to us) and may not be reproduced, scraped, redistributed, or used to train AI models without our written permission. Violating this may result in termination of your access and legal action.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Disclaimer</h2>
      <p>The site is provided "as is." We make no guarantees about availability, accuracy, or fitness for a particular purpose. We're a small startup doing our best — we appreciate your patience as we build.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Limitation of Liability</h2>
      <p>To the fullest extent permitted by law, Little Sound is not liable for any indirect, incidental, or consequential damages arising from your use of this site.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Changes to These Terms</h2>
      <p>We may update these terms as the product evolves. We'll update the "last updated" date at the top and notify you of material changes by email.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Governing Law</h2>
      <p>These terms are governed by the laws of the State of Washington, United States.</p>
 
      <h2 style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "1.25rem", marginTop: "2.5rem", marginBottom: "0.75rem" }}>Contact</h2>
      <p>Questions? Reach us at <a href="mailto:hello@thelittlesound.com" style={{ color: "#1A7A8A" }}>hello@thelittlesound.com</a>.</p>
 
      <p style={{ marginTop: "3rem", paddingTop: "2rem", borderTop: "1px solid #E8DFC8", color: "#7A9AAA", fontSize: "0.875rem" }}>
        © {new Date().getFullYear()} Little Sound. All rights reserved.
      </p>
    </main>
  );
}
 
