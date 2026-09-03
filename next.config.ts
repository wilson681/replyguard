import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Browser QA and Cloudflare Tunnel can reach the local dev server through
  // these loopback hosts without Next.js blocking its development assets.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
};

export default nextConfig;
