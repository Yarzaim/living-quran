import { NextResponse } from "next/server";
import { isAllowedSyncResource } from "@/config/sync-resources";
import { getCfDefaultCache } from "@/lib/cloudflare";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { QfApiError, QfConfigError, qfFetchSyncSnapshotStream } from "@/lib/quran-foundation";

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

/**
 * Protected, streaming Quran Foundation Content Sync snapshot endpoint.
 * - Per-IP sliding-window rate limit (10 snapshots / 10 min)
 * - Strict resource group + ID allowlist (HTTP 403 for any other resource)
 * - Streams upstream body directly (zero full-body buffering in RAM); Next.js / host
 *   HTTP layer handles single-pass gzip/br compression when client sends Accept-Encoding.
 */
export async function GET(request: Request) {
  const cors = buildCorsHeaders(request);

  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    namespace: "sync-snapshot",
    key: ip,
    limit: 25,
    windowMs: 60 * 1000,
    cfBindingName: "SYNC_SNAPSHOT_LIMITER",
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many snapshot downloads. Please try again later." },
      {
        status: 429,
        headers: {
          ...cors,
          "Cache-Control": "no-store",
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const group = searchParams.get("group")?.trim() ?? "";
  const idStr = searchParams.get("id")?.trim() ?? "";
  const id = /^\d+$/.test(idStr) ? Number.parseInt(idStr, 10) : NaN;

  if (!isAllowedSyncResource(group, id)) {
    return NextResponse.json(
      { error: "Requested snapshot resource is not on the app allowlist." },
      { status: 403, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }

  try {
    const upstream = await qfFetchSyncSnapshotStream(group, id);
    if (!upstream.body) {
      return NextResponse.json(
        { error: "Upstream snapshot returned empty body." },
        { status: 502, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }

    // On Cloudflare Workers Free (10ms CPU limit), never software-gzip 37 MB in JS;
    // stream upstream bytes directly and let Cloudflare's edge compress on the wire
    // automatically (0 ms Worker CPU). On local Node.js, allow gzip stream if requested.
    const isCloudflareWorker = getCfDefaultCache() !== null;
    const encodingParam = searchParams.get("encoding");
    const wantsJsGzip =
      encodingParam === "gzip" ||
      (!isCloudflareWorker &&
        encodingParam !== "raw" &&
        typeof CompressionStream !== "undefined");

    if (wantsJsGzip && typeof CompressionStream !== "undefined") {
      const responseHeaders = new Headers({
        ...cors,
        "Content-Type": "application/gzip",
        "X-Snapshot-Format": "json+gzip",
        "Cache-Control": "no-store",
        Vary: "Origin",
      });
      const gzipStream = upstream.body.pipeThrough(new CompressionStream("gzip"));
      return new NextResponse(gzipStream, {
        status: 200,
        headers: responseHeaders,
      });
    }

    const responseHeaders = new Headers({
      ...cors,
      "Content-Type": "application/json; charset=utf-8",
      "X-Snapshot-Format": "json",
      "Cache-Control": "no-store",
      Vary: "Origin, Accept-Encoding",
    });

    return new NextResponse(upstream.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (err) {
    if (err instanceof QfConfigError) {
      return NextResponse.json(
        { error: "Sync service is not configured." },
        { status: 503, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }
    if (err instanceof QfApiError) {
      return NextResponse.json(
        { error: err.message },
        {
          status: err.status >= 400 && err.status < 600 ? err.status : 502,
          headers: { ...cors, "Cache-Control": "no-store" },
        }
      );
    }
    return NextResponse.json(
      { error: "Unable to stream content snapshot." },
      { status: 502, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }
}
