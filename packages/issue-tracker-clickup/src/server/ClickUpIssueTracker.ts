/**
 * ClickUp as an issue tracker. A scope is a workspace (ClickUp's "team") id and a key is the
 * task's custom id where it has one, else its own id. A status of type closed or done is closed.
 */
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type {
  IssueActor,
  IssueCapabilities,
  IssueComment,
  IssueState,
  StandaloneIssueTrackerDescriptor,
} from "@t3tools/contracts";
import type {
  StandaloneIssueTrackerApi,
  TrackerIssueSummary,
} from "@t3tools/source-control-core/server/IssueTracker";

import * as ClickUpApi from "./ClickUpApi.ts";

const HOST = "app.clickup.com";
/** Workspace pages one listing call reads while client-side filters leave it short. */
const MAX_PAGES = 5;

const DESCRIPTOR: StandaloneIssueTrackerDescriptor = {
  tracker: ClickUpApi.KIND,
  displayName: "ClickUp",
  host: HOST,
  scopeNoun: "workspace",
  credential: {
    label: "Personal API token",
    helpUrl: "https://developer.clickup.com/docs/authentication",
  },
};

/**
 * No edit, labels, assignees, create or events: none are implemented. `search` matches task
 * names on this side, because the workspace task endpoint has no free-text filter.
 */
const CAPABILITIES: IssueCapabilities = {
  create: false,
  edit: false,
  comment: true,
  labels: false,
  assignees: false,
  reactions: false,
  templates: false,
  linkedPullRequests: false,
  events: false,
  search: true,
};

const TASK_ID = /^[A-Za-z0-9]+$/u;

/**
 * `app.clickup.com/t/<task id>` or `app.clickup.com/t/<team id>/<id or custom id>`. The short
 * form names no workspace, so its scope and workspace are empty.
 */
export function parseClickUpIssueUrl(url: URL) {
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== HOST) return null;
  const parts = url.pathname.split("/").filter((part) => part.length > 0);
  if (parts[0] !== "t") return null;
  const [, first, second] = parts;
  if (parts.length === 2 && first !== undefined && TASK_ID.test(first)) {
    return { host: HOST, workspace: "", scope: "", key: first };
  }
  const valid = second !== undefined && (TASK_ID.test(second) || ClickUpApi.isCustomId(second));
  if (parts.length === 3 && first !== undefined && /^\d+$/u.test(first) && valid) {
    return { host: HOST, workspace: first, scope: first, key: second };
  }
  return null;
}

/** ClickUp writes dates as Unix milliseconds in a string. */
const iso = (millis: string) =>
  Option.match(DateTime.make(Number(millis)), {
    onNone: () => DateTime.formatIso(DateTime.makeUnsafe(0)),
    onSome: DateTime.formatIso,
  });

const isClosed = (status: ClickUpApi.ClickUpStatus) =>
  status.type === "closed" || status.type === "done";

const toState = (status: ClickUpApi.ClickUpStatus): IssueState => ({
  category: isClosed(status) ? "closed" : "open",
  name: status.status,
});

const loginOf = (user: ClickUpApi.ClickUpUser) =>
  user.username?.trim() || user.email?.trim() || String(user.id);

const toActor = (user: ClickUpApi.ClickUpUser): IssueActor => ({
  login: loginOf(user),
  name: user.username ?? null,
  avatarUrl: user.profilePicture ?? null,
});

const keyOf = (task: ClickUpApi.ClickUpTask) => task.custom_id?.trim() || task.id;

function taskUrl(task: ClickUpApi.ClickUpTask, team: string) {
  const custom = task.custom_id?.trim();
  return custom
    ? `https://${HOST}/t/${task.team_id ?? team}/${custom}`
    : `https://${HOST}/t/${task.id}`;
}

function toSummary(task: ClickUpApi.ClickUpTask, team: string): TrackerIssueSummary {
  const closedAt = task.date_closed ?? task.date_done;
  return {
    key: keyOf(task),
    displayKey: keyOf(task),
    title: task.name,
    url: taskUrl(task, team),
    author: task.creator == null ? null : toActor(task.creator),
    state: toState(task.status),
    createdAt: iso(task.date_created),
    updatedAt: iso(task.date_updated ?? task.date_created),
    closedAt: isClosed(task.status) && closedAt != null ? iso(closedAt) : null,
    assignees: (task.assignees ?? []).map(toActor),
    labels: (task.tags ?? []).map((tag) => ({ name: tag.name, color: null })),
    // The task endpoints carry no comment count.
    commentCount: 0,
  };
}

const toComment = (comment: ClickUpApi.ClickUpComment): IssueComment => ({
  id: comment.id,
  author: comment.user == null ? null : toActor(comment.user),
  body: comment.comment_text ?? "",
  createdAt: iso(comment.date),
  url: null,
});

/** A full page of comments may have older ones behind it; the cursor is `<date>:<id>`. */
const commentsCursor = (comments: ReadonlyArray<ClickUpApi.ClickUpComment>) => {
  const last = comments.at(-1);
  return comments.length >= ClickUpApi.COMMENT_PAGE && last !== undefined
    ? `${last.date}:${last.id}`
    : null;
};

/** `<page>:<index>`, where the next listing call carries on within ClickUp's fixed pages. */
function parseListCursor(cursor: string | undefined) {
  const match = /^(\d+):(\d+)$/u.exec(cursor ?? "");
  return match === null
    ? { page: 0, index: 0 }
    : { page: Number(match[1]), index: Number(match[2]) };
}

export const make: Effect.Effect<StandaloneIssueTrackerApi, never, ClickUpApi.ClickUpApi> =
  Effect.gen(function* () {
    const clickup = yield* ClickUpApi.ClickUpApi;

    const findStatus = Effect.fn("ClickUpIssueTracker.findStatus")(function* (
      task: ClickUpApi.ClickUpTask,
    ) {
      const listId = task.list?.id;
      return listId === undefined ? [task.status] : yield* clickup.listStatuses(listId);
    });

    const api: StandaloneIssueTrackerApi = {
      kind: ClickUpApi.KIND,
      capabilities: CAPABILITIES,
      standalone: DESCRIPTOR,
      parseIssueUrl: parseClickUpIssueUrl,

      probeCredential: (credential) =>
        Effect.all([clickup.user(credential), clickup.teams(credential)], {
          concurrency: 2,
        }).pipe(
          Effect.map(([me, teams]) => ({
            account: loginOf(me),
            scopes: teams.flatMap((team) =>
              team.id.trim() && team.name.trim() ? [{ key: team.id, name: team.name }] : [],
            ),
          })),
        ),

      getViewer: () => clickup.user().pipe(Effect.map(loginOf)),

      listIssues: Effect.fn("ClickUpIssueTracker.listIssues")(function* (input) {
        const team = input.scope.trim();
        const me = input.involvement === "all" ? null : yield* clickup.user();
        const text = input.query?.trim().toLowerCase() ?? "";
        const labels = input.labels ?? [];
        const keep = (task: ClickUpApi.ClickUpTask) => {
          const tags = new Set((task.tags ?? []).map((tag) => tag.name.toLowerCase()));
          const closed = isClosed(task.status);
          return (
            (input.state === "all" || closed === (input.state === "closed")) &&
            labels.every((label) => tags.has(label.toLowerCase())) &&
            (text === "" ||
              task.name.toLowerCase().includes(text) ||
              keyOf(task).toLowerCase() === text) &&
            (input.assignee === undefined ||
              (task.assignees ?? []).some((user) => loginOf(user) === input.assignee)) &&
            (me === null ||
              input.involvement === "assigned" ||
              (input.involvement === "authored"
                ? task.creator?.id === me.id
                : // ClickUp cannot filter by mention; watching is the nearest it keeps.
                  (task.watchers ?? []).some((user) => user.id === me.id)))
          );
        };
        let { page, index } = parseListCursor(input.cursor);
        const items: TrackerIssueSummary[] = [];
        for (let read = 0; read < MAX_PAGES; read += 1) {
          const tasks = yield* clickup.teamTasks(team, {
            page,
            order_by: input.sort,
            // Done-type statuses come without it; closed-type ones only with it.
            ...(input.state === "open" ? {} : { include_closed: true }),
            ...(me !== null && input.involvement === "assigned"
              ? { "assignees[]": [String(me.id)] }
              : {}),
            ...(labels.length === 0 ? {} : { "tags[]": labels }),
          });
          const full = tasks.length >= ClickUpApi.TASK_PAGE;
          for (let at = index; at < tasks.length; at += 1) {
            const task = tasks[at]!;
            if (!keep(task)) continue;
            items.push(toSummary(task, team));
            if (items.length >= input.limit) {
              const next =
                at + 1 < tasks.length ? `${page}:${at + 1}` : full ? `${page + 1}:0` : null;
              return { items, nextCursor: next };
            }
          }
          if (!full) return { items, nextCursor: null };
          page += 1;
          index = 0;
        }
        // shortcut: stops after MAX_PAGES so a sparse filter cannot read the whole workspace.
        return { items, nextCursor: `${page}:0` };
      }),

      getIssue: Effect.fn("ClickUpIssueTracker.getIssue")(function* (input) {
        const team = input.scope.trim();
        const [task, comments, me] = yield* Effect.all(
          [
            clickup.task(team, input.key),
            clickup.comments(team, input.key),
            clickup.user().pipe(Effect.orElseSucceed(() => null)),
          ],
          { concurrency: 3 },
        );
        const statuses = yield* findStatus(task).pipe(Effect.orElseSucceed(() => [task.status]));
        return {
          ...toSummary(task, team),
          commentCount: comments.length,
          body: task.markdown_description ?? task.description ?? "",
          viewer: me === null ? null : loginOf(me),
          viewerPermissions: {
            setState: true,
            comment: true,
            edit: true,
            labels: true,
            assignees: true,
          },
          states: statuses.map(toState),
          comments: comments.map(toComment),
          commentsCursor: commentsCursor(comments),
          events: [],
          linkedPullRequests: [],
        };
      }),

      getComments: Effect.fn("ClickUpIssueTracker.getComments")(function* (input) {
        const split = input.cursor.indexOf(":");
        const before =
          split > 0
            ? { start: input.cursor.slice(0, split), startId: input.cursor.slice(split + 1) }
            : undefined;
        const comments = yield* clickup.comments(input.scope.trim(), input.key, before);
        return { comments: comments.map(toComment), nextCursor: commentsCursor(comments) };
      }),

      comment: (input) => clickup.addComment(input.scope.trim(), input.key, input.body),

      setState: Effect.fn("ClickUpIssueTracker.setState")(function* (input) {
        const team = input.scope.trim();
        const task = yield* clickup.task(team, input.key);
        const statuses = yield* findStatus(task);
        // ClickUp stores status names lower case but shows them as typed.
        const wanted = statuses.find(
          (status) => status.status.toLowerCase() === input.state.trim().toLowerCase(),
        );
        if (wanted === undefined) {
          return yield* ClickUpApi.fail(
            "setState",
            "failed",
            `This task's list has no status "${input.state}".`,
          );
        }
        if (wanted.status === task.status.status) return;
        yield* clickup.setStatus(team, input.key, wanted.status);
      }),
    };
    return api;
  });
