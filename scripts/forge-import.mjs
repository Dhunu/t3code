// Copies T3 Code's threads, attachments, scheduled tasks and settings into ~/.forge; never writes ~/.t3.
// Usage: node scripts/forge-import.mjs [--force]. --force re-syncs: backs up Forge's database to
// ~/.forge/backups, rebuilds it, then restores Forge's workflow state and tasks and keeps its config.
// Secrets, sign-ins and the environment id stay behind: they belong to T3 Code's install.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";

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
const resync = NodeFS.existsSync(db);
if (
  resync &&
  NodeChildProcess.spawnSync("pgrep", ["-f", "/Forge.app/Contents/MacOS/Forge"]).status === 0
) {
  console.error("forge-import: quit Forge first; the rebuild replaces its database.");
  process.exit(1);
}
let backup = null;
if (resync) {
  backup = NodePath.join(forge, "backups", new Date().toISOString().replaceAll(":", "-"));
  NodeFS.mkdirSync(backup, { recursive: true });
  for (const suffix of ["", "-wal", "-shm"]) {
    if (NodeFS.existsSync(db + suffix)) {
      NodeFS.copyFileSync(db + suffix, NodePath.join(backup, "statev2.sqlite" + suffix));
    }
  }
  console.log(`forge-import: backed up Forge's database to ${backup}`);
}

// T3 Code keeps an idle chat's agent session open, which the rebuild reads as work to resume and
// skips. Import a consistent snapshot instead, with sessions of threads that have no run in
// progress marked stopped there; threads mid-run are still skipped. ~/.t3 itself is only read.
const snapshot = NodePath.join(forge, "t3-snapshot.sqlite");
NodeFS.rmSync(snapshot, { force: true });
const snapshotResult = NodeChildProcess.spawnSync("sqlite3", [
  NodePath.join(from, "statev2.sqlite"),
  `.backup '${snapshot.replaceAll("'", "''")}'`,
]);
if (snapshotResult.status !== 0) {
  console.error(`forge-import: could not snapshot T3 Code's database: ${snapshotResult.stderr}`);
  process.exit(1);
}
{
  const sqlite = new NodeSqlite.DatabaseSync(snapshot);
  const busy = `SELECT thread_id FROM orchestration_v2_projection_runs
    WHERE status IN ('preparing', 'starting', 'running', 'waiting', 'queued')`;
  sqlite.exec(`UPDATE orchestration_v2_projection_provider_threads SET status = 'idle'
    WHERE status = 'active' AND thread_id NOT IN (${busy})`);
  sqlite.exec(`UPDATE orchestration_v2_projection_provider_sessions SET status = 'stopped'
    WHERE status NOT IN ('stopped', 'error')
      AND (thread_id IS NULL OR thread_id NOT IN (${busy}))
      AND provider_session_id NOT IN (
        SELECT provider_session_id FROM orchestration_v2_projection_provider_session_bindings
        WHERE thread_id IN (${busy}))`);
  sqlite.close();
}

// migrate-dev-db skips thread families a server would resume, so both apps never drive one session.
// shortcut: "all" is a large limit; migrate-dev-db has no unlimited flag.
const result = NodeChildProcess.spawnSync(
  process.execPath,
  [
    "apps/server/scripts/migrate-dev-db.ts",
    "--source",
    snapshot,
    "--base-dir",
    forge,
    "--projects",
    "100000",
    "--threads-per-project",
    "1000000",
  ],
  { stdio: "inherit", cwd: NodePath.join(import.meta.dirname, "..") },
);
NodeFS.rmSync(snapshot, { force: true });
if (result.status !== 0) {
  console.error("forge-import: database import failed; ~/.t3 was not modified.");
  process.exit(result.status ?? 1);
}

// The rebuild clears scheduled tasks (so a copy never runs them twice) and Forge's workflow state.
{
  const sqlite = new NodeSqlite.DatabaseSync(db);
  const columns = (schema, table) =>
    sqlite
      .prepare(`PRAGMA ${schema}.table_info(${table})`)
      .all()
      .map((row) => row.name);
  const copyRows = (schema, table) => {
    const theirs = new Set(columns(schema, table));
    const shared = columns("main", table).filter((name) => theirs.has(name));
    if (shared.length === 0) return 0;
    const list = shared.map((name) => `"${name}"`).join(", ");
    return Number(
      sqlite
        .prepare(
          `INSERT OR IGNORE INTO main."${table}" (${list}) SELECT ${list} FROM ${schema}."${table}"`,
        )
        .run().changes,
    );
  };
  sqlite.exec(
    `ATTACH DATABASE '${NodePath.join(from, "statev2.sqlite").replaceAll("'", "''")}' AS t3`,
  );
  if (backup !== null) {
    sqlite.exec(
      `ATTACH DATABASE '${NodePath.join(backup, "statev2.sqlite").replaceAll("'", "''")}' AS old`,
    );
    const workflowTables = sqlite
      .prepare(
        "SELECT name FROM old.sqlite_master WHERE type = 'table' AND name LIKE 'workflow\\_%' ESCAPE '\\'",
      )
      .all()
      .map((row) => row.name);
    let rows = 0;
    for (const table of workflowTables) rows += copyRows("old", table);
    console.log(`forge-import: kept ${rows} rows of Forge workflow state.`);
    console.log(`forge-import: kept ${copyRows("old", "scheduled_tasks")} Forge scheduled tasks.`);
  }
  console.log(`forge-import: copied ${copyRows("t3", "scheduled_tasks")} T3 Code scheduled tasks.`);
  sqlite.close();
}

const copied = [];
// Images and files that imported threads point at; existing files are left alone.
NodeFS.cpSync(NodePath.join(from, "attachments"), NodePath.join(to, "attachments"), {
  recursive: true,
  force: false,
});
copied.push("attachments");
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
  // A re-sync keeps Forge's own settings; only a first import takes T3 Code's.
  NodeFS.cpSync(source, NodePath.join(to, name), { recursive: true, force: !resync });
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
