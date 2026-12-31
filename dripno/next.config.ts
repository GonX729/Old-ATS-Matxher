import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
  reactStrictMode: true,
  // This project lives in its own folder inside a larger repository.
  turbopack: { root: path.resolve(__dirname) },
  async headers() {
    return [
      {
        source: '/:dir(models|textures|stills|products|brand)/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ];
  },
};

export default config;
