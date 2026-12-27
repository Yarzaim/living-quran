import { NextResponse } from "next/server";
import { ANDROID_APP_RELEASE } from "@/config/app-release";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

/**
 * Returns the latest signed Android release metadata for in-app update checks.
 * Always served with Cache-Control: no-store so installed apps detect new releases promptly.
 */
export async function GET(request: Request) {
  const cors = buildCorsHeaders(request);
  return NextResponse.json(ANDROID_APP_RELEASE, {
    headers: {
      ...cors,
      "Cache-Control": "no-store",
    },
  });
}
