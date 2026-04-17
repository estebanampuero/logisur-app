import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // mapbox-gl solo corre en el browser — le decimos a Next que no intente
  // bundlearlo en el servidor, tanto en Turbopack (serverExternalPackages)
  // como en Webpack clásico (config.externals).
  serverExternalPackages: ["mapbox-gl"],

  turbopack: {},

  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = [...(config.externals ?? []), { "mapbox-gl": "mapbox-gl" }];
    }
    return config;
  },
};

export default nextConfig;
