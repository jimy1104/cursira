import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server bundle for Docker / Azure App Service.
  output: 'standalone',
};

export default nextConfig;
