import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  devIndicators: false,
  // AGENTS.md in this repository is written by hand.
  agentRules: false,
  turbopack: { root: import.meta.dirname },
};
export default config;
