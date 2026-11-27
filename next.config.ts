import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp / heic-convert / mammoth use native or large deps: keep them out of the bundle
  serverExternalPackages: ["sharp", "heic-convert", "mammoth"],
  async headers() {
    return [
      {
        // The extension frames /panel (EXTENSION_SPEC §4.3). Only the extension, the listing site and
        // this app itself may do so; any other page can't frame it (clickjacking).
        source: "/panel",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self' chrome-extension: https://www.immobilienscout24.de http://localhost:3000" }],
      },
    ];
  },
};

export default nextConfig;
