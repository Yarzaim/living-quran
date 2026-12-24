import { NextResponse } from "next/server";
import {
  isAllowedSyncResource,
  parseAndValidateResourcesParam,
  SYNC_CHECK_INTERVAL_MS,
  SYNC_MAX_AGE_MS,
} from "@/config/sync-resources";
import { buildCorsHeaders, handleCorsPreflight } from "@/lib/cors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { QfApiError, QfConfigError, qfFetchSyncDelta } from "@/lib/quran-foundation";

interface QfSyncMutation {
  sequence?: number;
  type?: string;
  resource_group?: string;
  resource_id?: number;
  snapshot_url?: string | null;
  [key: string]: unknown;
}

interface QfSyncResponse {
  sync?: {
    sync_until_sequence?: number;
    has_more?: boolean;
    next_page_url?: string | null;
    next_sync_token?: string | null;
    mutations?: QfSyncMutation[];
  };
}

export async function OPTIONS(request: Request) {
  return handleCorsPreflight(request);
}

/**
 * Protected Quran Foundation Content Sync delta/bootstrap proxy.
 * - Per-IP sliding-window rate limit (30 req / 60s)
 * - Strict resource allowlist (rejects wildcards and non-allowlisted IDs with 403)
 * - Rewrites QF snapshot_url to our own `/api/sync/snapshot?group=...&id=...`
 * - Always Cache-Control: no-store so removals and updates apply immediately
 */
export async function GET(request: Request) {
  const cors = buildCorsHeaders(request);

  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    namespace: "sync-delta",
    key: ip,
    limit: 60,
    windowMs: 60 * 1000,
    cfBindingName: "SYNC_DELTA_LIMITER",
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sync requests. Please try again shortly." },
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
  const rawResources = searchParams.get("resources") ?? "";
  const validated = parseAndValidateResourcesParam(rawResources);
  if (!validated) {
    return NextResponse.json(
      { error: "Requested sync resources are missing or not on the app allowlist." },
      { status: 403, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }

  const bootstrap = searchParams.get("bootstrap") === "true";
  const syncToken = searchParams.get("sync_token")?.trim() ?? "";
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "100", 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, rawLimit)) : 100;

  if (!bootstrap && !syncToken) {
    return NextResponse.json(
      { error: "Either bootstrap=true or sync_token is required." },
      { status: 400, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }

  // QF /resources/sync expects comma-separated IDs per group (e.g. word_by_word_translations:59,104)
  const grouped = new Map<string, number[]>();
  for (const v of validated) {
    const list = grouped.get(v.group) ?? [];
    list.push(v.id);
    grouped.set(v.group, list);
  }
  const normalizedResources = Array.from(grouped.entries())
    .map(([g, ids]) => `${g}:${ids.join(",")}`)
    .join(";");
  const upstreamParams = new URLSearchParams({
    resources: normalizedResources,
    limit: String(limit),
  });
  if (bootstrap) {
    upstreamParams.set("bootstrap", "true");
  } else {
    upstreamParams.set("sync_token", syncToken);
  }

  try {
    const raw = await qfFetchSyncDelta<QfSyncResponse>(upstreamParams.toString());
    const mutations = (raw.sync?.mutations ?? []).map((m) => {
      let rewrittenSnapshotUrl: string | null = null;
      if (
        m.snapshot_url &&
        typeof m.resource_group === "string" &&
        typeof m.resource_id === "number" &&
        isAllowedSyncResource(m.resource_group, m.resource_id)
      ) {
        rewrittenSnapshotUrl = `/api/sync/snapshot?group=${encodeURIComponent(
          m.resource_group
        )}&id=${m.resource_id}`;
      }
      return {
        ...m,
        snapshot_url: rewrittenSnapshotUrl,
      };
    });

    return NextResponse.json(
      {
        sync: {
          sync_until_sequence: raw.sync?.sync_until_sequence ?? null,
          has_more: Boolean(raw.sync?.has_more),
          next_sync_token: raw.sync?.next_sync_token ?? null,
          mutations,
        },
        policy: {
          checkIntervalMs: SYNC_CHECK_INTERVAL_MS,
          maxAgeMs: SYNC_MAX_AGE_MS,
        },
      },
      {
        headers: {
          ...cors,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    if (err instanceof QfConfigError) {
      return NextResponse.json(
        { error: "Sync service is not configured." },
        { status: 503, headers: { ...cors, "Cache-Control": "no-store" } }
      );
    }
    if (err instanceof QfApiError) {
      return NextResponse.json(
        { error: "Unable to complete content sync request." },
        {
          status: err.status === 429 ? 429 : 502,
          headers: { ...cors, "Cache-Control": "no-store" },
        }
      );
    }
    return NextResponse.json(
      { error: "Unable to complete content sync request." },
      { status: 502, headers: { ...cors, "Cache-Control": "no-store" } }
    );
  }
}
