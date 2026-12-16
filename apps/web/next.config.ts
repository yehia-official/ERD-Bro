import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["openai", "pg"],
  experimental: {
    typedEnv: true
  }
};

export default nextConfig;