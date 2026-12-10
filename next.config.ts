import type { NextConfig } from "next";

// `npm run build:app` sets BUILD_TARGET=app: a static copy of the game for the iPhone/Android app.
const app = process.env.BUILD_TARGET === "app";

const nextConfig: NextConfig = {
  ...(app
    ? {
        output: "export",
        images: { unoptimized: true },
        trailingSlash: true,
        // The API routes are moved aside for this build, so files that import them can't type-check here.
        // The web build and `npm run typecheck` check the same code with everything in place.
        typescript: { ignoreBuildErrors: true },
      }
    : {}),
  // Cache Components turns on Partial Prerendering, which a static export can't use: web only.
  cacheComponents: !app,
  partialPrefetching: !app,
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
