// Renames "T3 Code" to "Forge" in the web app's copy, keeping translations; re-run after rebases.
// Usage: node scripts/forge-rebrand-copy.mjs
// Lines about the phone app or legacy profile names keep "T3 Code": those still mean T3's app.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const root = NodePath.resolve(import.meta.dirname, "..");
const KEEP =
  /phone|iphone|android|mobile|app store|T3 Code for GitHub|T3 Code \((?:Alpha|Dev|Beta|Nightly)\)/i;
// These match or parse T3 Code's own strings (tool prefixes, pairing labels) or use it as sample data.
const SKIP_FILES =
  /(?:t3McpToolPresentation|peerPairingCode)(?:\.test)?\.ts$|(?:paletteSearch|speech)\.test\.ts$/;
const rename = (text) => text.replaceAll("T3 Code", "Forge").replaceAll("T3%20Code", "Forge");

// 1. Rewrite source lines, skipping the ones that still mean T3's own apps.
let filesChanged = 0;
const walk = (dir) => {
  for (const entry of NodeFS.readdirSync(dir, { withFileTypes: true })) {
    const file = NodePath.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== "translations") walk(file);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !SKIP_FILES.test(entry.name)) {
      const text = NodeFS.readFileSync(file, "utf8");
      if (!/T3 Code|T3%20Code/.test(text)) continue;
      const next = text
        .split("\n")
        .map((line) => (KEEP.test(line) ? line : rename(line)))
        .join("\n");
      if (next !== text) {
        NodeFS.writeFileSync(file, next);
        filesChanged++;
      }
    }
  }
};
// The same roots gt.config.json scans for the web catalog.
for (const dir of ["apps/web/src", "packages/client-runtime/src", "packages/shared/src"]) {
  walk(NodePath.join(root, dir));
}

// 2. Regenerate en.json offline for every app whose catalog scans these roots. gt generate moves each
// locale's translation to the new key, so nothing is lost.
for (const app of ["apps/web", "apps/mobile"]) {
  const generated = NodeChildProcess.spawnSync(
    process.execPath,
    ["node_modules/gt/bin/main.js", "generate"],
    {
      cwd: NodePath.join(root, app),
      stdio: "inherit",
    },
  );
  if (generated.status !== 0) process.exit(generated.status ?? 1);
}
console.log(`forge-rebrand-copy: renamed copy in ${filesChanged} source files.`);
