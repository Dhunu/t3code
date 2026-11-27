/**
 * The Twik Tracker as an issue tracker. It is one plan, so it has one scope, `twik`; a task's
 * workstream, priority and tags show as labels. An issue key is the task slug. Planned, in
 * progress and blocked tasks are open; done and cancelled are closed.
 */
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type {
  IssueActor,
  IssueCapabilities,
  IssueState,
  StandaloneIssueTrackerDescriptor,
} from "@t3tools/contracts";
import type {
  IssueTrackerCredential,
  StandaloneIssueTrackerApi,
  TrackerIssueSummary,
} from "@t3tools/source-control-core/server/IssueTracker";

import * as TwikCli from "./TwikCli.ts";

export const SCOPE = "twik";
const HOST = "localhost";
const DEFAULT_APP_URL = "http://localhost:3200";
const DEFAULT_WORKSTREAM = "engineering";
// shortcut: reads at most 500 tasks per listing, raise when the tracker outgrows it.
const MAX_TASKS = "500";

const STATUSES = ["planned", "in_progress", "blocked", "done", "cancelled"] as const;
type Status = (typeof STATUSES)[number];

const DESCRIPTOR: StandaloneIssueTrackerDescriptor = {
  tracker: TwikCli.KIND,
  displayName: "Twik Tracker",
  host: HOST,
  scopeNoun: "tracker",
  credential: {
    // Forge requires a secret, but the CLI signs in as the folder's TRACKER_USER.
    label: "Access note (any text, such as local)",
    helpUrl: null,
    fields: [
      { key: "folder", label: "Tracker folder", placeholder: TwikCli.DEFAULT_FOLDER },
      { key: "appUrl", label: "Tracker web address", placeholder: DEFAULT_APP_URL },
      { key: "workstream", label: "Workstream for new tasks", placeholder: DEFAULT_WORKSTREAM },
    ],
  },
};

const CAPABILITIES: IssueCapabilities = {
  create: true,
  edit: true,
  comment: true,
  labels: false,
  assignees: false,
  reactions: false,
  templates: false,
  linkedPullRequests: false,
  events: false,
  search: true,
};

const UserRef = Schema.Struct({ id: Schema.String, name: Schema.String });

const Task = Schema.Struct({
  slug: Schema.String,
  title: Schema.String,
  description: Schema.optional(Schema.String),
  workstream: Schema.String,
  status: Schema.Literals(STATUSES),
  priority: Schema.String,
  completedAt: Schema.optional(Schema.NullOr(Schema.String)),
  tags: Schema.optional(Schema.Array(Schema.String)),
  blockedReason: Schema.optional(Schema.NullOr(Schema.String)),
  notes: Schema.optional(
    Schema.Array(Schema.Struct({ at: Schema.String, by: UserRef, text: Schema.String })),
  ),
  createdBy: Schema.optional(Schema.NullOr(UserRef)),
  assignee: Schema.optional(Schema.NullOr(UserRef)),
  createdAt: Schema.String,
  updatedAt: Schema.String,
});
export type TwikTask = typeof Task.Type;

const decodeTask = Schema.decodeUnknownEffect(Schema.fromJsonString(Task));
const decodeTasks = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Task)));
const decodeActor = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({ user: UserRef })),
);

const isClosed = (status: Status) => status === "done" || status === "cancelled";

export const toState = (status: Status): IssueState =>
  isClosed(status)
    ? { category: "closed", name: status, closeReason: status === "done" ? "completed" : status }
    : { category: "open", name: status };

const toActor = (user: { readonly name: string }): IssueActor => ({
  login: user.name,
  name: user.name,
  avatarUrl: null,
});

const appUrlOf = (credential: IssueTrackerCredential) =>
  (credential.fields["appUrl"]?.trim() || DEFAULT_APP_URL).replace(/\/+$/u, "");

export function toSummary(task: TwikTask, appUrl: string): TrackerIssueSummary {
  return {
    key: task.slug,
    displayKey: task.slug,
    title: task.title,
    url: `${appUrl}/tasks/${task.slug}`,
    author: task.createdBy == null ? null : toActor(task.createdBy),
    state: toState(task.status),
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    closedAt: isClosed(task.status) ? (task.completedAt ?? task.updatedAt) : null,
    assignees: task.assignee == null ? [] : [toActor(task.assignee)],
    labels: [task.priority, task.workstream, ...(task.tags ?? [])].map((name) => ({
      name,
      color: null,
    })),
    commentCount: task.notes?.length ?? 0,
  };
}

/** `http://localhost:3200/tasks/<slug>`, the tracker's own task page. */
export function parseTwikIssueUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  // shortcut: only a locally served tracker is recognised, widen it if the tracker is deployed.
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return null;
  const key = /^\/tasks\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/u.exec(url.pathname)?.[1];
  return key === undefined ? null : { host: HOST, workspace: url.host, scope: SCOPE, key };
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export const make: Effect.Effect<StandaloneIssueTrackerApi, never, TwikCli.TwikCli> = Effect.gen(
  function* () {
    const cli = yield* TwikCli.TwikCli;

    const malformed = (operation: string) => (cause: unknown) =>
      TwikCli.fail(operation, "failed", "The tracker CLI printed something unexpected.", cause);

    // A slug is checked before it reaches argv, so it can never read as a flag.
    const requireSlug = (operation: string, key: string) =>
      SLUG.test(key)
        ? Effect.succeed(key)
        : Effect.fail(TwikCli.fail(operation, "not-found", `"${key}" is not a task slug.`));

    const whoami = (operation: string, credential?: IssueTrackerCredential) =>
      cli.run(operation, ["whoami", "--json"], credential).pipe(
        Effect.flatMap((out) => decodeActor(out).pipe(Effect.mapError(malformed(operation)))),
        Effect.map((actor) => actor.user.name),
      );

    const show = (operation: string, slug: string) =>
      cli
        .run(operation, ["show", slug, "--json"])
        .pipe(Effect.flatMap((out) => decodeTask(out).pipe(Effect.mapError(malformed(operation)))));

    const api: StandaloneIssueTrackerApi = {
      kind: TwikCli.KIND,
      capabilities: CAPABILITIES,
      standalone: DESCRIPTOR,
      parseIssueUrl: parseTwikIssueUrl,

      probeCredential: (credential) =>
        whoami("probeCredential", credential).pipe(
          Effect.map((account) => ({
            account,
            workspace: URL.parse(appUrlOf(credential))?.host,
            scopes: [{ key: SCOPE, name: "Twik" }],
          })),
        ),

      getViewer: () => whoami("getViewer"),

      listIssues: Effect.fn("TwikIssueTracker.listIssues")(function* (input) {
        const appUrl = appUrlOf(yield* cli.credential("listIssues"));
        const tasks = yield* cli
          .run("listIssues", ["list", "--json", `--limit=${MAX_TASKS}`])
          .pipe(
            Effect.flatMap((out) =>
              decodeTasks(out).pipe(Effect.mapError(malformed("listIssues"))),
            ),
          );
        const query = input.query?.trim().toLowerCase();
        const viewer = input.involvement === "all" ? "" : input.viewer;
        const kept = tasks.filter(
          (task) =>
            (input.state === "all" || (input.state === "closed") === isClosed(task.status)) &&
            (input.involvement !== "assigned" || task.assignee?.name === viewer) &&
            (input.involvement !== "authored" || task.createdBy?.name === viewer) &&
            (input.involvement !== "mentioned" ||
              (task.notes ?? []).some((note) => note.text.includes(viewer))) &&
            (input.assignee === undefined || task.assignee?.name === input.assignee) &&
            (input.labels ?? []).every((label) =>
              [task.priority, task.workstream, ...(task.tags ?? [])].includes(label),
            ) &&
            (!query ||
              task.slug.includes(query) ||
              task.title.toLowerCase().includes(query) ||
              (task.description ?? "").toLowerCase().includes(query)),
        );
        const field = input.sort === "created" ? "createdAt" : "updatedAt";
        // ISO timestamps from one source sort as text.
        const sorted = kept.toSorted((a, b) => b[field].localeCompare(a[field]));
        const start = /^\d+$/u.test(input.cursor ?? "") ? Number(input.cursor) : 0;
        const end = start + input.limit;
        return {
          items: sorted.slice(start, end).map((task) => toSummary(task, appUrl)),
          nextCursor: end < sorted.length ? String(end) : null,
        };
      }),

      getIssue: Effect.fn("TwikIssueTracker.getIssue")(function* (input) {
        const slug = yield* requireSlug("getIssue", input.key);
        const [credential, task, viewer] = yield* Effect.all(
          [
            cli.credential("getIssue"),
            show("getIssue", slug),
            whoami("getIssue").pipe(Effect.orElseSucceed(() => null)),
          ],
          { concurrency: 3 },
        );
        const summary = toSummary(task, appUrlOf(credential));
        return {
          ...summary,
          body:
            task.status === "blocked" && task.blockedReason
              ? `**Blocked:** ${task.blockedReason}\n\n${task.description ?? ""}`
              : (task.description ?? ""),
          viewer,
          viewerPermissions: {
            setState: true,
            comment: true,
            edit: true,
            labels: false,
            assignees: false,
          },
          states: STATUSES.map(toState),
          comments: (task.notes ?? []).map((note, index) => ({
            id: `note-${index}`,
            author: toActor(note.by),
            body: note.text,
            createdAt: note.at,
            url: null,
          })),
          commentsCursor: null,
          events: [],
          linkedPullRequests: [],
        };
      }),

      // Every note comes with the issue.
      getComments: () => Effect.succeed({ comments: [], nextCursor: null }),

      create: Effect.fn("TwikIssueTracker.create")(function* (input) {
        const credential = yield* cli.credential("create");
        const workstream = credential.fields["workstream"]?.trim() || DEFAULT_WORKSTREAM;
        const out = yield* cli.run("create", [
          "add",
          `--title=${input.title}`,
          `--workstream=${workstream}`,
          ...(input.body.trim() ? [`--description=${input.body}`] : []),
          ...(input.labels.length > 0 ? [`--tags=${input.labels.join(",")}`] : []),
        ]);
        const slug = /^Created (\S+) /mu.exec(out)?.[1];
        if (slug === undefined) return yield* malformed("create")(out);
        return { key: slug, displayKey: slug, url: `${appUrlOf(credential)}/tasks/${slug}` };
      }),

      comment: Effect.fn("TwikIssueTracker.comment")(function* (input) {
        const slug = yield* requireSlug("comment", input.key);
        // `--` keeps a note that starts with a dash from reading as a flag.
        yield* cli.run("comment", ["note", slug, "--", input.body]);
      }),

      update: Effect.fn("TwikIssueTracker.update")(function* (input) {
        const slug = yield* requireSlug("update", input.key);
        if (input.title === undefined && input.body === undefined) return;
        yield* cli.run("update", [
          "edit",
          slug,
          ...(input.title === undefined ? [] : [`--title=${input.title}`]),
          ...(input.body === undefined ? [] : [`--description=${input.body}`]),
        ]);
      }),

      /** `blocked` needs a reason, asked for as `blocked: <reason>`. */
      setState: Effect.fn("TwikIssueTracker.setState")(function* (input) {
        const slug = yield* requireSlug("setState", input.key);
        const [name = "", ...rest] = input.state.split(":");
        const status = STATUSES.find((candidate) => candidate === name.trim());
        const reason = rest.join(":").trim();
        if (status === undefined) {
          return yield* TwikCli.fail(
            "setState",
            "failed",
            `"${input.state}" is not a task status.`,
          );
        }
        if (status === "blocked" && !reason) {
          return yield* TwikCli.fail(
            "setState",
            "failed",
            'Blocking a task needs a reason: ask for "blocked: <reason>".',
          );
        }
        yield* cli.run("setState", [
          "status",
          slug,
          status,
          ...(reason ? [`--reason=${reason}`] : []),
        ]);
      }),
    };
    return api;
  },
);
