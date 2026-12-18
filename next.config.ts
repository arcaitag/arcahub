import type { NextConfig } from "next";

/**
 * ARCA Hub – Next.js Konfiguration
 * - Kein Caching benutzerspezifischer Daten (cacheComponents aus): jede Seite wird
 *   pro Anfrage mit den Rechten der angemeldeten Person gerendert.
 * - Sicherheits-Header; die Content-Security-Policy (mit Nonce) setzt src/proxy.ts.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  cacheComponents: false,
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: "26mb" },
  },
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Keine Zwischenspeicherung von Seiten mit personenbezogenen oder finanziellen Daten
      { source: "/((?!_next/static|_next/image|favicon.ico|arca-logo.svg).*)", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
};

export default nextConfig;
