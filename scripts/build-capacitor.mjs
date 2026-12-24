import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const API_DIR = path.join(ROOT, "src", "app", "api");
const BACKUP_DIR = path.join(ROOT, ".capacitor-api-backup");

if (fs.existsSync(BACKUP_DIR)) {
  console.error(
    "Found leftover .capacitor-api-backup directory. Restore it to src/app/api before building."
  );
  process.exit(1);
}

let movedApi = false;
try {
  if (fs.existsSync(API_DIR)) {
    fs.renameSync(API_DIR, BACKUP_DIR);
    movedApi = true;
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
}
