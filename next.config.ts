import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack: (config, { isServer }) => {
    // mapbox-gl es solo para el browser — evita intentar compilarlo en el servidor
    if (isServer) {
      config.externals = [...(config.externals ?? []), { "mapbox-gl": "mapbox-gl" }];
    }
    return config;
  },
};

export default nextConfig;
