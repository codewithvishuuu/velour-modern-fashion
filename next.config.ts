import type { NextConfig } from "next";

const config: NextConfig = {
  images: {
    formats: ["image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "n5qeuai3.us-east.insforge.app",
        pathname: "/api/storage/**",
      },
    ],
    // The image optimizer's SSRF guard rejects any upstream address whose
    // ipaddr.js range is not "unicast". On networks using DNS64/NAT64
    // (e.g. 64:ff9b::/96 well-known prefix), the InsForge Storage hostname
    // resolves to RFC 6052 addresses and every /_next/image request for
    // product photos fails with 400 '"url" parameter is not allowed',
    // breaking product galleries and order-history thumbnails. Hosts are
    // still strictly pinned by remotePatterns above, so this only disables
    // the IP-based check for those two allow-listed origins.
    dangerouslyAllowLocalIP: true,
  },
};

export default config;
