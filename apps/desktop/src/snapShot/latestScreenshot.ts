// @effect-diagnostics nodeBuiltinImport:off globalDate:off -- Platform boundary: reads the macOS screenshots folder, at the user's click.
// Forge: finds the newest macOS screenshot (Cmd-Shift-3/4/5) so the composer can attach it in one click.
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import type { DesktopLatestScreenshot } from "@t3tools/contracts";

const MAX_AGE_MS = 2 * 60 * 60 * 1000;
const MAX_BYTES = 25 * 1024 * 1024;
const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};
// macOS names them "Screenshot …" (older: "Screen Shot …"); CleanShot uses "CleanShot …".
const SCREENSHOT_NAME = /^(Screenshot|Screen Shot|CleanShot)\b/;

/** The folder macOS saves screenshots to: `defaults` when set, else the Desktop. */
function screenshotFolder(): string {
  const result = NodeChildProcess.spawnSync(
    "defaults",
    ["read", "com.apple.screencapture", "location"],
    { encoding: "utf8", timeout: 2000 },
  );
  const configured = result.status === 0 ? result.stdout.trim() : "";
  return configured
    ? configured.replace(/^~(?=\/|$)/, NodeOS.homedir())
    : NodePath.join(NodeOS.homedir(), "Desktop");
}

export function pickLatest(
  files: ReadonlyArray<{ readonly name: string; readonly mtimeMs: number; readonly size: number }>,
  nowMs: number,
) {
  return (
    files
      .filter(
        (file) =>
          SCREENSHOT_NAME.test(file.name) &&
          MIME[NodePath.extname(file.name).toLowerCase()] !== undefined &&
          nowMs - file.mtimeMs <= MAX_AGE_MS &&
          file.size <= MAX_BYTES,
      )
      .toSorted((left, right) => right.mtimeMs - left.mtimeMs)[0] ?? null
  );
}

export async function readLatestScreenshot(
  folder = screenshotFolder(),
  nowMs = Date.now(),
): Promise<DesktopLatestScreenshot | null> {
  const names = await NodeFSP.readdir(folder).catch(() => []);
  const files = await Promise.all(
    names.map(async (name) => {
      const stat = await NodeFSP.stat(NodePath.join(folder, name)).catch(() => null);
      return stat?.isFile() ? { name, mtimeMs: stat.mtimeMs, size: stat.size } : null;
    }),
  );
  const latest = pickLatest(
    files.filter((file) => file !== null),
    nowMs,
  );
  if (latest === null) return null;
  const mimeType = MIME[NodePath.extname(latest.name).toLowerCase()] ?? "image/png";
  const bytes = await NodeFSP.readFile(NodePath.join(folder, latest.name));
  return {
    name: latest.name,
    mimeType,
    dataUrl: `data:${mimeType};base64,${bytes.toString("base64")}`,
    modifiedAt: new Date(latest.mtimeMs).toISOString(),
  };
}
