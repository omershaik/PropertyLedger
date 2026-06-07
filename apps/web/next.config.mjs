/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    typedRoutes: true,
  },
  // Allow Next to compile workspace packages (TS source) directly.
  transpilePackages: ["@propertyledger/core", "@propertyledger/api-schemas"],
};

export default nextConfig;
