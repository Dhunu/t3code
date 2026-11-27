// Forge first-run import: copies T3 Code's threads and settings into ~/.forge, never writing ~/.t3.
// Usage: node scripts/forge-import.mjs [--force]
// Secrets, sign-ins and the environment id stay behind: they belong to T3 Code's install.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const force = process.argv.includes("--force");
const t3 = NodePath.join(NodeOS.homedir(), ".t3");
const forge = process.env.T3CODE_HOME || NodePath.join(NodeOS.homedir(), ".forge");
const from = NodePath.join(t3, "userdata");
const to = NodePath.join(forge, "userdata");
const db = NodePath.join(to, "statev2.sqlite");

if (!NodeFS.existsSync(NodePath.join(from, "statev2.sqlite"))) {
  console.log("forge-import: no T3 Code data at ~/.t3/userdata, nothing to import.");
  process.exit(0);
}
if (NodeFS.existsSync(db) && !force) {
  console.log(`forge-import: ${db} already exists; skipping (pass --force to re-import).`);
  process.exit(0);
}
NodeFS.mkdirSync(to, { recursive: true });

// migrate-dev-db skips thread families a server would resume, so both apps never drive one session.
// shortcut: "all" is a large limit; migrate-dev-db has no unlimited flag.
const result = NodeChildProcess.spawnSync(
  process.execPath,
  [
    "apps/server/scripts/migrate-dev-db.ts",
    "--base-dir",
    forge,
    "--projects",
    "100000",
    "--threads-per-project",
    "1000000",
  ],
  { stdio: "inherit", cwd: NodePath.join(import.meta.dirname, "..") },
);
if (result.status !== 0) {
  console.error("forge-import: database import failed; ~/.t3 was not modified.");
  process.exit(result.status ?? 1);
}

const copied = [];
for (const name of [
  "settings.json",
  "client-settings.json",
  "desktop-settings.json",
  "keybindings.json",
  "model-manifest.json",
  "themes",
  "providers",
  "speech",
]) {
  const source = NodePath.join(from, name);
  if (!NodeFS.existsSync(source)) continue;
  NodeFS.cpSync(source, NodePath.join(to, name), { recursive: true, force: true });
  copied.push(name);
}
// Forge's own themes (Paper and Ink) ship with the repo; publish them beside the imported ones.
NodeFS.cpSync(
  NodePath.join(import.meta.dirname, "..", "assets", "forge", "themes"),
  NodePath.join(to, "themes"),
  {
    recursive: true,
    force: true,
  },
);
copied.push("Forge themes");
// Provider runtimes T3 Code already downloaded (e.g. the Antigravity ACP runtime), so they work without reinstalling.
for (const tool of ["antigravity-acp"]) {
  const source = NodePath.join(t3, "tools", tool);
  const target = NodePath.join(forge, "tools", tool);
  if (!NodeFS.existsSync(source) || NodeFS.existsSync(target)) continue;
  NodeFS.cpSync(source, target, { recursive: true });
  copied.push(`tools/${tool}`);
}
const workflows = NodePath.join(t3, "workflows");
if (NodeFS.existsSync(workflows) && NodeFS.readdirSync(workflows).length > 0) {
  NodeFS.cpSync(workflows, NodePath.join(forge, "workflows"), { recursive: true, force: false });
  copied.push("workflows/");
}
console.log(`forge-import: done. Copied ${copied.join(", ") || "no config files"} into ${forge}.`);
