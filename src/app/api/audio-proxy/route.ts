import { NextResponse } from "next/server";

const QF_ALLOWED_AUDIO_HOSTS = new Set(["download.quranicaudio.com"]);

function isAllowedAudioUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;

    if (QF_ALLOWED_AUDIO_HOSTS.has(parsed.hostname)) {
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

  const targetUrl = isAllowedAudioUrl(rawTarget);
  if (!targetUrl) {
    return NextResponse.json(
      { error: "Audio URL hostname is not on the Quran Foundation allowlist." },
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
    const upstream = await fetch(targetUrl.toString(), {
      method: "GET",
      headers: upstreamHeaders,
      cache: "no-store",
      redirect: "error",
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Upstream audio fetch failed (HTTP ${upstream.status}).` },
        { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 }
      );
    }

    const responseHeaders = new Headers();
    responseHeaders.set(
      "Content-Type",
      upstream.headers.get("content-type") ?? "audio/mpeg"
    );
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
      { error: "Unable to stream audio from Quran Foundation CDN." },
      { status: 502 }
    );
  }
}
