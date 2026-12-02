import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/admin/database", destination: "/admin/users#database", permanent: false },
      { source: "/admin/feedback", destination: "/admin/users#feedback", permanent: false },
    ];
  },
};

export default nextConfig;
