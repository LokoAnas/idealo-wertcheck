// CORS for the browser extension (EXTENSION_SPEC §5.2): only /api/listing, only the extension's
// origin. EXTENSION_ORIGIN is the exact origin (chrome-extension://<id>). Without it (development)
// any chrome-extension:// origin is allowed. Everything else on the server stays same-origin.

export function allowedExtensionOrigin(origin: string | null, configured = process.env.EXTENSION_ORIGIN): string | null {
  if (!origin || !origin.startsWith("chrome-extension://")) return null;
  const want = configured?.trim();
  if (want) return origin === want ? origin : null;
  return origin; // development: any extension
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const ok = allowedExtensionOrigin(origin);
  if (!ok) return {};
  return {
    "Access-Control-Allow-Origin": ok,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
