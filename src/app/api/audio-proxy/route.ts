import { NextResponse } from "next/server";
import { ALLOWED_TRANSLATION_AUDIO_HOSTS } from "@/lib/translation-audio";

const ALLOWED_AUDIO_HOSTS = new Set<string>([
  "download.quranicaudio.com",
  ...ALLOWED_TRANSLATION_AUDIO_HOSTS,
]);

const MAX_ALLOWLISTED_REDIRECTS = 2;

function isAllowedAudioUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;

    if (ALLOWED_AUDIO_HOSTS.has(parsed.hostname)) {
      return parsed;
    }

    // Allow AlQuran Cloud CDN strictly when explicit dev fallback mode is enabled
    if (
      process.env.DATA_FALLBACK_MODE?.trim().toLowerCase() === "alquran_cloud" &&
      parsed.hostname === "cdn.islamic.network"
    ) {
      return parsed;
    }

    return null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawTarget = searchParams.get("url")?.trim() ?? "";

  let currentUrl = isAllowedAudioUrl(rawTarget);
  if (!currentUrl) {
    return NextResponse.json(
      { error: "Audio URL hostname is not on the verified allowlist." },
      { status: 403 }
    );
  }

  const upstreamHeaders: HeadersInit = {
    Accept: "audio/*,*/*;q=0.9",
  };

  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    upstreamHeaders["Range"] = rangeHeader;
  }

  try {
    let upstream: Response | null = null;

    for (let hop = 0; hop <= MAX_ALLOWLISTED_REDIRECTS; hop += 1) {
      upstream = await fetch(currentUrl.toString(), {
        method: "GET",
        headers: upstreamHeaders,
        cache: "no-store",
        redirect: "manual",
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get("location");
        void upstream.body?.cancel();
        if (!location || hop === MAX_ALLOWLISTED_REDIRECTS) {
          return NextResponse.json(
            { error: "Upstream redirect rejected." },
            { status: 403 }
          );
        }
        const nextRaw = new URL(location, currentUrl).toString();
        const nextAllowed = isAllowedAudioUrl(nextRaw);
        if (!nextAllowed) {
          return NextResponse.json(
            { error: "Upstream redirect target is not on the verified allowlist." },
            { status: 403 }
          );
        }
        currentUrl = nextAllowed;
        continue;
      }

      break;
    }

    if (!upstream) {
      return NextResponse.json({ error: "No upstream response." }, { status: 502 });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Upstream audio fetch failed (HTTP ${upstream.status}).` },
        { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 }
      );
    }

    const contentType = (upstream.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.startsWith("audio/") && !contentType.includes("octet-stream")) {
      return NextResponse.json(
        { error: "Upstream response is not an audio stream." },
        { status: 403 }
      );
    }

    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", upstream.headers.get("content-type") ?? "audio/mpeg");
    responseHeaders.set("Accept-Ranges", upstream.headers.get("accept-ranges") ?? "bytes");
    responseHeaders.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=3600");

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) responseHeaders.set("Content-Length", contentLength);

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) responseHeaders.set("Content-Range", contentRange);

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to stream audio from verified CDN." },
      { status: 502 }
    );
  }
}
