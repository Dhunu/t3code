import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type {
  IssueTrackerCredential,
  StandaloneIssueTrackerApi,
} from "@t3tools/source-control-core/server/IssueTracker";

import * as TwikCli from "./TwikCli.ts";
import * as TwikIssueTracker from "./TwikIssueTracker.ts";

const STORED: IssueTrackerCredential = {
  token: "local",
  fields: { folder: "/w/twik-tracker", appUrl: "http://localhost:3200/" },
};

const ANGEL = { id: "u1", name: "Angel" };
const THEO = { id: "u2", name: "Theo" };

const task = (slug: string, extra: Record<string, unknown> = {}) => ({
  slug,
  title: `Task ${slug}`,
  description: "Some **markdown**",
  workstream: "engineering",
  status: "planned",
  priority: "P1",
  dueDate: null,
  completedAt: null,
  links: [],
  notes: [],
  tags: ["ios"],
  blockedReason: null,
  createdBy: ANGEL,
  assignee: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-02T00:00:00.000Z",
  schedule: { health: "unscheduled", days: null },
  ...extra,
});

const TASKS = [
  task("old-open", {
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-11-20T00:00:00.000Z",
  }),
  task("new-blocked", {
    status: "blocked",
    blockedReason: "waiting on Apple",
    assignee: THEO,
    createdAt: "2026-11-10T00:00:00.000Z",
  }),
  task("shipped", {
    status: "done",
    completedAt: "2026-11-05T00:00:00.000Z",
    createdAt: "2026-11-03T00:00:00.000Z",
  }),
  task("dropped", { status: "cancelled", createdAt: "2026-10-15T00:00:00.000Z" }),
];

/** Answers each CLI run by its command word, the way the tracker would print. */
function fakeCli(answers: Record<string, (args: ReadonlyArray<string>) => string>) {
  const runs: Array<ReadonlyArray<string>> = [];
  const cli = Layer.succeed(
    TwikCli.TwikCli,
    TwikCli.TwikCli.of({
      run: (operation, args) => {
        runs.push(args);
        const answer = answers[args[0] ?? ""];
        return answer === undefined
          ? Effect.fail(TwikCli.fail(operation, "failed", `No answer for ${args[0]}`))
          : Effect.sync(() => answer(args));
      },
      credential: () => Effect.succeed(STORED),
    }),
  );
  const tracker = TwikIssueTracker.make.pipe(
    Effect.map(
      (api) =>
        api as StandaloneIssueTrackerApi &
          Required<Pick<StandaloneIssueTrackerApi, "create" | "comment" | "update" | "setState">>,
    ),
    Effect.provide(cli),
  );
  return { tracker, runs };
}

const READS = {
  list: () => JSON.stringify(TASKS),
  whoami: () => JSON.stringify({ user: ANGEL, via: "cli", role: "superadmin" }),
};

const target = { cwd: "/w/web", host: "localhost", scope: "twik" };
const listInput = {
  ...target,
  state: "all",
  involvement: "all",
  limit: 30,
  sort: "created",
} as const;

describe("TwikIssueTracker", () => {
  it.effect("lists every state newest-created first, with createdAt", () =>
    Effect.gen(function* () {
      const { tracker, runs } = fakeCli(READS);
      const page = yield* (yield* tracker).listIssues(listInput);
      expect(page.items.map((item) => item.key)).toEqual([
        "new-blocked",
        "shipped",
        "dropped",
        "old-open",
      ]);
      expect(page.items[0]).toMatchObject({
        createdAt: "2026-11-10T00:00:00.000Z",
        state: { category: "open", name: "blocked" },
        url: "http://localhost:3200/tasks/new-blocked",
        assignees: [{ login: "Theo" }],
        labels: [{ name: "P1" }, { name: "engineering" }, { name: "ios" }],
      });
      expect(page.items[1]).toMatchObject({
        state: { category: "closed", name: "done", closeReason: "completed" },
        closedAt: "2026-11-05T00:00:00.000Z",
      });
      expect(runs).toEqual([["list", "--json", "--limit=500"]]);
    }),
  );

  it.effect("keeps open or closed, sorts by update, and pages by offset", () =>
    Effect.gen(function* () {
      const { tracker } = fakeCli(READS);
      const api = yield* tracker;
      const open = yield* api.listIssues({
        ...listInput,
        state: "open",
        sort: "updated",
        limit: 1,
      });
      expect(open.items.map((item) => item.key)).toEqual(["old-open"]);
      expect(open.nextCursor).toBe("1");
      const next = yield* api.listIssues({
        ...listInput,
        state: "open",
        sort: "updated",
        limit: 1,
        cursor: "1",
      });
      expect(next.items.map((item) => item.key)).toEqual(["new-blocked"]);
      expect(next.nextCursor).toBeNull();
      const closed = yield* api.listIssues({ ...listInput, state: "closed" });
      expect(closed.items.map((item) => item.key)).toEqual(["shipped", "dropped"]);
    }),
  );

  it.effect("narrows by query, assignee and involvement", () =>
    Effect.gen(function* () {
      const { tracker } = fakeCli(READS);
      const api = yield* tracker;
      const keys = (page: { readonly items: ReadonlyArray<{ readonly key: string }> }) =>
        page.items.map((item) => item.key);
      expect(keys(yield* api.listIssues({ ...listInput, query: "SHIP" }))).toEqual(["shipped"]);
      expect(keys(yield* api.listIssues({ ...listInput, assignee: "Theo" }))).toEqual([
        "new-blocked",
      ]);
      expect(
        keys(yield* api.listIssues({ ...listInput, involvement: "assigned", viewer: "Angel" })),
      ).toEqual([]);
    }),
  );

  it.effect("reads an issue with its notes as comments and the five statuses", () =>
    Effect.gen(function* () {
      const { tracker, runs } = fakeCli({
        ...READS,
        show: () =>
          JSON.stringify(
            task("new-blocked", {
              status: "blocked",
              blockedReason: "waiting on Apple",
              notes: [{ at: "2026-11-11T00:00:00.000Z", by: THEO, text: "Pinged Apple." }],
            }),
          ),
      });
      const detail = yield* (yield* tracker).getIssue({ ...target, key: "new-blocked" });
      expect(detail.body).toBe("**Blocked:** waiting on Apple\n\nSome **markdown**");
      expect(detail.viewer).toBe("Angel");
      expect(detail.commentCount).toBe(1);
      expect(detail.comments).toEqual([
        {
          id: "note-0",
          author: { login: "Theo", name: "Theo", avatarUrl: null },
          body: "Pinged Apple.",
          createdAt: "2026-11-11T00:00:00.000Z",
          url: null,
        },
      ]);
      expect(detail.states.map((state) => `${state.category}:${state.name}`)).toEqual([
        "open:planned",
        "open:in_progress",
        "open:blocked",
        "closed:done",
        "closed:cancelled",
      ]);
      expect(runs).toContainEqual(["show", "new-blocked", "--json"]);
    }),
  );

  it.effect("refuses a key that is not a slug before running anything", () =>
    Effect.gen(function* () {
      const { tracker, runs } = fakeCli(READS);
      const error = yield* (yield* tracker)
        .getIssue({ ...target, key: "--hard" })
        .pipe(Effect.flip);
      expect(error.reason).toBe("not-found");
      expect(runs).toEqual([]);
    }),
  );

  it.effect("writes through add, note, edit and status with safe arguments", () =>
    Effect.gen(function* () {
      const { tracker, runs } = fakeCli({
        add: () => `Created fix-login (unassigned).\n${JSON.stringify(task("fix-login"))}`,
        note: () => "Note added to fix-login.",
        edit: () => "",
        status: () => "fix-login: blocked",
      });
      const api = yield* tracker;
      const created = yield* api.create({
        ...target,
        title: "Fix login",
        body: "-x body",
        labels: [],
        assignees: [],
      });
      expect(created).toEqual({
        key: "fix-login",
        displayKey: "fix-login",
        url: "http://localhost:3200/tasks/fix-login",
      });
      yield* api.comment({ ...target, key: "fix-login", body: "--json; rm -rf /" });
      yield* api.update({ ...target, key: "fix-login", title: "Fix login now" });
      yield* api.setState({ ...target, key: "fix-login", state: "blocked: needs a: design" });
      expect(runs).toEqual([
        ["add", "--title=Fix login", "--workstream=engineering", "--description=-x body"],
        ["note", "fix-login", "--", "--json; rm -rf /"],
        ["edit", "fix-login", "--title=Fix login now"],
        ["status", "fix-login", "blocked", "--reason=needs a: design"],
      ]);
    }),
  );

  it.effect("refuses to block without a reason, and unknown statuses", () =>
    Effect.gen(function* () {
      const { tracker, runs } = fakeCli({});
      const api = yield* tracker;
      const blocked = yield* api
        .setState({ ...target, key: "x1", state: "blocked" })
        .pipe(Effect.flip);
      expect(blocked.detail).toContain("reason");
      const unknown = yield* api
        .setState({ ...target, key: "x1", state: "open" })
        .pipe(Effect.flip);
      expect(unknown.detail).toContain("not a task status");
      expect(runs).toEqual([]);
    }),
  );

  it.effect("probes a credential as the CLI's account with the one scope", () =>
    Effect.gen(function* () {
      const { tracker } = fakeCli(READS);
      const probe = yield* (yield* tracker).probeCredential(STORED);
      expect(probe).toEqual({
        account: "Angel",
        workspace: "localhost:3200",
        scopes: [{ key: "twik", name: "Twik" }],
      });
    }),
  );

  it.effect("reports output it cannot read as a failure", () =>
    Effect.gen(function* () {
      const { tracker } = fakeCli({ list: () => "not json" });
      const error = yield* (yield* tracker).listIssues(listInput).pipe(Effect.flip);
      expect(error.reason).toBe("failed");
    }),
  );
});

describe("parseTwikIssueUrl", () => {
  it("reads a local task page", () => {
    expect(
      TwikIssueTracker.parseTwikIssueUrl(new URL("http://localhost:3200/tasks/fix-login")),
    ).toEqual({ host: "localhost", workspace: "localhost:3200", scope: "twik", key: "fix-login" });
    expect(TwikIssueTracker.parseTwikIssueUrl(new URL("https://example.com/tasks/x1"))).toBeNull();
    expect(TwikIssueTracker.parseTwikIssueUrl(new URL("http://localhost:3200/board"))).toBeNull();
  });
});

describe("TwikCli", () => {
  it("passes arguments as positional parameters to a login shell", () => {
    const { command, args } = TwikCli.shellCommand("~/t", ["note", "a-b", "--", "$(x)"]);
    expect(command).toBe("/bin/zsh");
    expect(args.slice(0, 1)).toEqual(["-lc"]);
    expect(args.slice(2)).toEqual(["zsh", "~/t", "note", "a-b", "--", "$(x)"]);
  });

  it("maps the CLI's errors to tracker failures", () => {
    expect(TwikCli.toFailure("getIssue", 1, 'Error: task "x" not found\n').reason).toBe(
      "not-found",
    );
    expect(TwikCli.toFailure("list", 1, "Error: Set TRACKER_USER=<your email>").reason).toBe(
      "unauthenticated",
    );
    expect(TwikCli.toFailure("list", 127, "zsh:1: command not found: pnpm").reason).toBe(
      "missing-tool",
    );
    expect(TwikCli.toFailure("add", 1, "Error: Workstream missing\n  workstream: x").detail).toBe(
      "Workstream missing",
    );
  });
});
