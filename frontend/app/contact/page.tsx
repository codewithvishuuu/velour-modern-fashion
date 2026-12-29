import type { Metadata } from "next"
import ScrollReveal from "@/components/ScrollReveal"
import ContactForm from "@/components/ContactForm"

export const metadata: Metadata = {
  title: "Contact",
  alternates: {
    canonical: "/contact",
  },
  description:
    "Get in touch with VELOUR client care — email, phone, or send us a message.",
}

export default function ContactPage() {
  return (
    <div className="page-pad">
      <div className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
        <ScrollReveal>
          <span className="eyebrow">Client Care</span>
          <h1 className="listing-title" style={{ marginTop: 12 }}>
            WE&rsquo;RE HERE TO HELP
          </h1>
        </ScrollReveal>

        <div className="contact-layout" style={{ marginTop: "clamp(32px, 5vw, 64px)" }}>
          <ScrollReveal>
            <dl className="contact-info-list" style={{ marginTop: 0 }}>
              <div>
                <dt>Email</dt>
                <dd>care@velour.example.com</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>+1 (555) 012-3456 · Mon–Fri, 9am–6pm EST</dd>
              </div>
              <div>
                <dt>Flagship Atelier</dt>
                <dd>
                  128 Mercer Street
                  <br />
                  New York, NY 10012
                </dd>
              </div>
              <div>
                <dt>Returns</dt>
                <dd>
                  Free within 30 days. Start a return by emailing us with your order
                  number.
                </dd>
              </div>
            </dl>
          </ScrollReveal>
          <ScrollReveal delay={120}>
            <ContactForm />
          </ScrollReveal>
        </div>
      </div>
    </div>
  )
}

