import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@google/genai"],
  distDir: process.env.DIST_DIR || ".next", // lets checks use their own build while the app keeps running
};
export default config;
