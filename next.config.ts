import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page depends on who is signed in, so pages are rendered per request
  // instead of using the prerendering options from the starter template.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
