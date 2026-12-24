import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: import.meta.dirname },
};
export default config;
