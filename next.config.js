/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Old CRA lives in /src (jsx + react-router). Do not treat it as Next pages.
  pageExtensions: ["ts", "tsx"],
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    // CDN / R2 public hosts (set NEXT_PUBLIC_MEDIA_BASE_URL after upload)
    remotePatterns: [
      { protocol: "https", hostname: "cdn.aroracars.com", pathname: "/**" },
      { protocol: "https", hostname: "*.r2.dev", pathname: "/**" },
      {
        protocol: "https",
        hostname: "pub-97aa06f84fee4faf8ee3253995fb1260.r2.dev",
        pathname: "/**",
      },
      { protocol: "https", hostname: "aroracars.com", pathname: "/images/**" },
      { protocol: "https", hostname: "www.aroracars.com", pathname: "/images/**" },
    ],
  },
  compress: true,
  reactStrictMode: true,
  // Prefer apex host to match SITE_URL / canonicals (GSC currently splits www + non-www).
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.aroracars.com" }],
        destination: "https://aroracars.com/:path*",
        permanent: true,
      },
      // Alias typo URL → canonical property page
      {
        source: "/propery",
        destination: "/property",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      // Standalone flats/rooms landing (static HTML, no site chrome)
      { source: "/property", destination: "/property.html" },
    ];
  },
  webpack: (config) => {
    config.watchOptions = { ...(config.watchOptions || {}), ignored: ["**/src/**"] };
    return config;
  },
};

module.exports = nextConfig;
