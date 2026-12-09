/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['three'],
  async rewrites() {
    return [{ source: '/eri-api/:path*', destination: (process.env.ERI_BACKEND_URL || 'http://127.0.0.1:8000') + '/:path*' }];
  },
};
module.exports = nextConfig;
