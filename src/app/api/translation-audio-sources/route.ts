import { NextResponse } from "next/server";
import { getActiveTranslationAudioSources } from "@/config/translation-audio-sources";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

/**
 * Live server-served translation audio registry.
 * - Never bundled into the Android APK.
 * - Always served with Cache-Control: no-store so disabling or declining a source
 *   on the server takes effect in installed apps immediately without an app update.
 */
export async function GET(request: Request) {
  const cors = buildCorsHeaders(request);
  return NextResponse.json(
    {
      sources: getActiveTranslationAudioSources(),
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        ...cors,
        "Cache-Control": "no-store",
      },
    }
  );
}
