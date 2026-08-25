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
  },
};

export default config;
