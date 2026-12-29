/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      { source: "/manifest.json", destination: "/api/manifest.json" },
      { source: "/catalog/:type/:id.json", destination: "/api/catalog/:type/:id" },
      { source: "/catalog/:type/:id/:extra.json", destination: "/api/catalog/:type/:id/:extra" },
      { source: "/catalog/:type/:id/:extra", destination: "/api/catalog/:type/:id/:extra" },
      { source: "/meta/:type/:id.json", destination: "/api/meta/:type/:id" },
      { source: "/stream/:type/:id.json", destination: "/api/stream/:type/:id" }
    ];
  }
};

module.exports = nextConfig;
