import type { Metadata } from "next"
import ScrollReveal from "@/components/ScrollReveal"

export const metadata: Metadata = {
  title: "Privacy Policy",
  alternates: {
    canonical: "/privacy",
  },
  description: "How VELOUR collects, uses and protects your personal information.",
}

export default function PrivacyPage() {
  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <ScrollReveal className="prose-page">
          <span className="eyebrow">Legal</span>
          <h1 style={{ marginTop: 12 }}>PRIVACY POLICY</h1>
          <p className="lede">
            Your trust matters. This policy explains what we collect, why we collect
            it, and the choices you have. It applies to this demo experience and is
            placeholder content for illustration purposes.
          </p>
          <div className="prose-body">
            <h2>1. Information we collect</h2>
            <p>
              When you browse, create an account or place an order, we may collect
              your name, email address, shipping address and payment details (in this
              demo, payment details are never transmitted or stored). We also collect
              limited technical data — browser type, device and anonymised usage
              analytics — to keep the site fast and working correctly.
            </p>
            <h2>2. How we use it</h2>
            <p>
              We use your information to fulfil orders, provide customer care, improve
              our products and — only with your consent — send you occasional emails
              about new arrivals and offers. We do not sell your personal data to
              third parties.
            </p>
            <h2>3. Cookies &amp; local storage</h2>
            <p>
              This site stores your shopping bag and wishlist in your
              browser&rsquo;s local storage so they survive page refreshes. No
              tracking cookies are set in this demonstration.
            </p>
            <h2>4. Data retention &amp; security</h2>
            <p>
              Personal data is retained only as long as necessary for the purposes
              above. Where a real backend is connected, data would be encrypted in
              transit and at rest, with access restricted to trained personnel.
            </p>
            <h2>5. Your rights</h2>
            <p>
              You may request access to, correction of, or deletion of your personal
              data at any time by contacting care@velour.example.com. You may also opt
              out of marketing communications from any email footer.
            </p>
            <h2>6. Changes to this policy</h2>
            <p>
              If we update this policy, the revised version will be posted on this
              page with an updated date. Continued use of the site after changes
              constitutes acceptance.
            </p>
            <p style={{ fontSize: 12 }}>Last updated: January 2026</p>
          </div>
        </ScrollReveal>
      </div>
    </div>
  )
}

