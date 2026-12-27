import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const API_DIR = path.join(ROOT, "src", "app", "api");
const BACKUP_DIR = path.join(ROOT, ".capacitor-api-backup");
const RELEASES_DIR = path.join(ROOT, "public", "releases");
const RELEASES_BACKUP_DIR = path.join(ROOT, ".capacitor-releases-backup");

function validateApiBaseUrl(rawValue) {
  const raw = (rawValue || "").trim();
  if (!raw) {
    console.error(
      "ERROR: NEXT_PUBLIC_API_BASE_URL is required for Capacitor APK builds (e.g. https://your-app.vercel.app)."
    );
    process.exit(1);
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    console.error(`ERROR: NEXT_PUBLIC_API_BASE_URL is not a valid URL: "${raw}"`);
    process.exit(1);
  }

  if (parsed.protocol !== "https:") {
    console.error(
      `ERROR: NEXT_PUBLIC_API_BASE_URL must use https:// for Android APK builds (got "${parsed.protocol}").`
    );
    process.exit(1);
  }

  const host = parsed.hostname.toLowerCase();
  const isLocal =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host === "0.0.0.0" ||
    host.endsWith(".localhost");

  if (isLocal) {
    console.error(
      `ERROR: NEXT_PUBLIC_API_BASE_URL must not point to localhost for Android APK builds (got "${host}").`
    );
    process.exit(1);
  }
}

validateApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL);

if (fs.existsSync(BACKUP_DIR)) {
  console.error(
    "Found leftover .capacitor-api-backup directory. Restore it to src/app/api before building."
  );
  process.exit(1);
}

let movedApi = false;
let movedReleases = false;
try {
  if (fs.existsSync(API_DIR)) {
    fs.renameSync(API_DIR, BACKUP_DIR);
    movedApi = true;
  }
  if (fs.existsSync(RELEASES_DIR)) {
    fs.renameSync(RELEASES_DIR, RELEASES_BACKUP_DIR);
    movedReleases = true;
  }

  const env = {
    ...process.env,
    CAPACITOR_BUILD: "1",
    NEXT_PUBLIC_CAPACITOR_BUILD: "1",
  };

  const nextBin = process.platform === "win32" ? "npx.cmd" : "npx";
  const result = spawnSync(nextBin, ["next", "build"], {
    cwd: ROOT,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
} finally {
  if (movedApi && fs.existsSync(BACKUP_DIR)) {
    fs.renameSync(BACKUP_DIR, API_DIR);
  }
  if (movedReleases && fs.existsSync(RELEASES_BACKUP_DIR)) {
    fs.renameSync(RELEASES_BACKUP_DIR, RELEASES_DIR);
  }
}
