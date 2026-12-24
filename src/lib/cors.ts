import { NextResponse } from "next/server";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

function getAllowedOrigins(): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const extra = process.env.ALLOWED_APP_ORIGINS?.trim();
  if (extra) {
    for (const raw of extra.split(",")) {
      const cleaned = raw.trim().replace(/\/+$/, "");
      if (cleaned) set.add(cleaned);
    }
  }
  return set;
}

export function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin")?.trim();
  if (!origin) return {};
  const allowed = getAllowedOrigins();
  if (!allowed.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Range, Accept-Encoding",
    "Access-Control-Expose-Headers":
      "Content-Length, Content-Range, Accept-Ranges, X-QF-Fetched-At, X-Snapshot-Format, Retry-After",
    Vary: "Origin",
  };
}

export function handleCorsPreflight(request: Request): NextResponse {
  const cors = buildCorsHeaders(request);
  return new NextResponse(null, {
    status: 204,
    headers: cors,
  });
}
