/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    // ancien site (Vercel) : les élèves sont envoyés vers le nouveau site (voir middleware.ts)
    OLD_SITE: process.env.VERCEL ? "1" : "",
  },
};

export default nextConfig;
