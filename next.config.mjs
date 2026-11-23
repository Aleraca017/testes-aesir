/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  serverExternalPackages: ["firebase-admin"],
  allowedDevOrigins: ["136.81.243.209", "136.81.243.209.sslip.io"],
  experimental: {
    serverActions: {
      allowedOrigins: [
        "136.81.243.209",
        "136.81.243.209.sslip.io",
        ...(process.env.ALLOWED_ORIGINS || "")
          .split(",")
          .map((o) => o.trim().replace(/^https?:\/\//, "").replace(/\/+$/, ""))
          .filter(Boolean),
      ],
    },
  },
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
