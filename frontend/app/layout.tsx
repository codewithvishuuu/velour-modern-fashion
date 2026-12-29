import type { Metadata, Viewport } from "next"
import { Cormorant_Garamond, Inter } from "next/font/google"
import "./globals.css"
import Navbar from "@/components/Navbar"
import Footer from "@/components/Footer"
import { StoreProvider } from "@/lib/store"
import { AuthProvider } from "@/lib/auth"
import { ToastProvider } from "@/components/Toast"

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
})

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  metadataBase: new URL("https://velour.example.com"),
  title: {
    default: "VELOUR | Modern Fashion",
    template: "%s | VELOUR",
  },
  description:
    "VELOUR is premium modern fashion for men and women. Considered silhouettes, refined essentials, honest fabrics — designed for now.",
  keywords: [
    "premium fashion",
    "modern fashion",
    "womenswear",
    "menswear",
    "VELOUR",
  ],
  openGraph: {
    title: "VELOUR | Modern Fashion",
    description:
      "Premium modern fashion for men and women. Designed for the everyday.",
    type: "website",
    siteName: "VELOUR",
    images: [
      {
        url: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=80",
        width: 1200,
        height: 630,
        alt: "VELOUR — The New Standard of Everyday",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "VELOUR | Modern Fashion",
    description:
      "Premium modern fashion for men and women. Designed for the everyday.",
    images: [
      "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=80",
    ],
  },
}

export const viewport: Viewport = {
  themeColor: "#16130f",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cormorant.variable} ${inter.variable}`}>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <AuthProvider>
          <StoreProvider>
            <ToastProvider>
              <Navbar />
              <main id="main-content">{children}</main>
              <Footer />
            </ToastProvider>
          </StoreProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
