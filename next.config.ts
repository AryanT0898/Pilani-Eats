import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stops other websites from showing this one inside a frame to trick people into tapping things.
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ],
  }],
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
