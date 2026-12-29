import Link from "next/link"
import { FacebookIcon, InstagramIcon, PinterestIcon } from "./Icons"
import BrandLogo from "./BrandLogo"

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Shop",
    links: [
      { label: "Women", href: "/women" },
      { label: "Men", href: "/men" },
      { label: "New Arrivals", href: "/women?sort=newest" },
      { label: "Sale", href: "/women?sub=outerwear" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Careers", href: "/about" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Shipping", href: "/contact" },
      { label: "Returns", href: "/contact" },
      { label: "FAQ", href: "/contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/privacy" },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__grid">
          <div className="footer__brand">
            <BrandLogo className="footer__logo" />
            <p className="footer__tagline">
              Premium modern fashion for men and women. Considered design, honest
              fabrics, lasting silhouettes.
            </p>
            <div className="footer__social">
              <a href="#" aria-label="VELOUR on Instagram">
                <InstagramIcon size={24} />
              </a>
              <a href="#" aria-label="VELOUR on Facebook">
                <FacebookIcon size={24} />
              </a>
              <a href="#" aria-label="VELOUR on Pinterest">
                <PinterestIcon size={24} />
              </a>
            </div>
          </div>

          {COLUMNS.map((col) => (
            <nav key={col.title} className="footer__col" aria-label={col.title}>
              <h3>{col.title}</h3>
              <ul>
                {col.links.map((link) => (
                  <li key={`${col.title}-${link.label}`}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="footer__bottom">
          <p>© {new Date().getFullYear()} VELOUR. All rights reserved.</p>
          <p>Designed for the everyday.</p>
        </div>
      </div>
    </footer>
  )
}
