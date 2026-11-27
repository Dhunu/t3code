/**
 * ClickUp's REST API (v2), signed with the personal token saved in Settings. The token goes in
 * `Authorization` bare, without a `Bearer` prefix.
 */
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { IssueTrackerKind } from "@t3tools/contracts";
import {
  IssueTrackerError,
  type IssueTrackerCredential,
} from "@t3tools/source-control-core/server/IssueTracker";
import * as IssueTrackerHost from "@t3tools/source-control-core/server/IssueTrackerHost";

export const KIND = IssueTrackerKind.make("clickup");
export const ORIGIN = "https://api.clickup.com/api/v2";
const REQUEST_TIMEOUT = "30 seconds";
/** ClickUp's fixed page sizes for workspace tasks and for comments. */
export const TASK_PAGE = 100;
export const COMMENT_PAGE = 25;

const User = Schema.Struct({
  id: Schema.Number,
  username: Schema.optional(Schema.NullOr(Schema.String)),
  email: Schema.optional(Schema.NullOr(Schema.String)),
  profilePicture: Schema.optional(Schema.NullOr(Schema.String)),
});
export type ClickUpUser = typeof User.Type;

const Status = Schema.Struct({ status: Schema.String, type: Schema.String });
export type ClickUpStatus = typeof Status.Type;

const Task = Schema.Struct({
  id: Schema.String,
  custom_id: Schema.optional(Schema.NullOr(Schema.String)),
  name: Schema.String,
  description: Schema.optional(Schema.NullOr(Schema.String)),
  markdown_description: Schema.optional(Schema.NullOr(Schema.String)),
  status: Status,
  date_created: Schema.String,
  date_updated: Schema.optional(Schema.NullOr(Schema.String)),
  date_closed: Schema.optional(Schema.NullOr(Schema.String)),
  date_done: Schema.optional(Schema.NullOr(Schema.String)),
  creator: Schema.optional(Schema.NullOr(User)),
  assignees: Schema.optional(Schema.NullOr(Schema.Array(User))),
  watchers: Schema.optional(Schema.NullOr(Schema.Array(User))),
  tags: Schema.optional(Schema.NullOr(Schema.Array(Schema.Struct({ name: Schema.String })))),
  list: Schema.optional(Schema.NullOr(Schema.Struct({ id: Schema.String }))),
  team_id: Schema.optional(Schema.NullOr(Schema.String)),
});
export type ClickUpTask = typeof Task.Type;

const Comment = Schema.Struct({
  id: Schema.String,
  comment_text: Schema.optional(Schema.NullOr(Schema.String)),
  user: Schema.optional(Schema.NullOr(User)),
  date: Schema.String,
});
export type ClickUpComment = typeof Comment.Type;

const ErrorBody = Schema.fromJsonString(
  Schema.Struct({ err: Schema.optional(Schema.NullOr(Schema.String)) }),
);
const decodeErrorBody = Schema.decodeUnknownOption(ErrorBody);

export const fail = (
  operation: string,
  reason: IssueTrackerError["reason"],
  detail: string,
  extra: { readonly retryAt?: number | undefined; readonly cause?: unknown } = {},
) =>
  new IssueTrackerError({
    tracker: KIND,
    operation,
    reason,
    detail,
    ...(extra.retryAt === undefined ? {} : { retryAt: extra.retryAt }),
    ...(extra.cause === undefined ? {} : { cause: extra.cause }),
  });

/** `X-RateLimit-Reset` is a Unix time; read as seconds unless it is already milliseconds. */
function retryAt(reset: string | undefined, retryAfter: string | undefined, now: number) {
  const at = Number(reset?.trim() || Number.NaN);
  if (Number.isSafeInteger(at) && at > 0) return at > 1e12 ? at : at * 1_000;
  const seconds = Number(retryAfter?.trim() || Number.NaN);
  return Number.isSafeInteger(seconds) ? now + seconds * 1_000 : undefined;
}

/** `ABC-123` is a custom task id; ClickUp's own ids have no dash. */
export const isCustomId = (key: string) => /^[A-Za-z][A-Za-z0-9]*-\d+$/u.test(key);

type QueryValue = string | number | boolean | ReadonlyArray<string> | undefined;
type Query = Readonly<Record<string, QueryValue>>;

export class ClickUpApi extends Context.Service<
  ClickUpApi,
  {
    /** Takes the credential so it can vet a new one before it is stored. */
    readonly user: (
      credential?: IssueTrackerCredential,
    ) => Effect.Effect<ClickUpUser, IssueTrackerError>;
    readonly teams: (
      credential?: IssueTrackerCredential,
    ) => Effect.Effect<
      ReadonlyArray<{ readonly id: string; readonly name: string }>,
      IssueTrackerError
    >;
    /** One fixed-size page of the workspace's tasks, `page` from 0. */
    readonly teamTasks: (
      team: string,
      query: Query & { readonly page: number },
    ) => Effect.Effect<ReadonlyArray<ClickUpTask>, IssueTrackerError>;
    readonly task: (team: string, key: string) => Effect.Effect<ClickUpTask, IssueTrackerError>;
    readonly listStatuses: (
      listId: string,
    ) => Effect.Effect<ReadonlyArray<ClickUpStatus>, IssueTrackerError>;
    /** Newest first; `before` is the date and id of the last comment already read. */
    readonly comments: (
      team: string,
      key: string,
      before?: { readonly start: string; readonly startId: string },
    ) => Effect.Effect<ReadonlyArray<ClickUpComment>, IssueTrackerError>;
    readonly addComment: (
      team: string,
      key: string,
      text: string,
    ) => Effect.Effect<void, IssueTrackerError>;
    readonly setStatus: (
      team: string,
      key: string,
      status: string,
    ) => Effect.Effect<void, IssueTrackerError>;
  }
>()("@t3tools/issue-tracker-clickup/server/ClickUpApi") {}

export const make = Effect.gen(function* () {
  const httpClient = yield* HttpClient.HttpClient;
  const host = yield* IssueTrackerHost.IssueTrackerHost;

  const storedToken = (operation: string) =>
    host.credentials
      .get(KIND)
      .pipe(
        Effect.flatMap(
          Effect.fromOption(() =>
            fail(operation, "unauthenticated", "ClickUp is not connected on this server."),
          ),
        ),
      );

  const refusal = Effect.fn("ClickUpApi.refusal")(function* (
    operation: string,
    response: HttpClientResponse.HttpClientResponse,
  ): Effect.fn.Return<never, IssueTrackerError> {
    const now = yield* Clock.currentTimeMillis;
    const body = yield* response.text.pipe(Effect.orElseSucceed(() => ""));
    const said = Option.match(decodeErrorBody(body), {
      onNone: () => undefined,
      onSome: (error) => error.err?.trim() || undefined,
    });
    if (response.status === 429) {
      return yield* fail(operation, "rate-limited", "ClickUp's rate limit was reached.", {
        retryAt: retryAt(
          response.headers["x-ratelimit-reset"],
          response.headers["retry-after"],
          now,
        ),
      });
    }
    if (response.status === 401) {
      return yield* fail(operation, "unauthenticated", said ?? "ClickUp rejected the API token.");
    }
    if (response.status === 404) {
      return yield* fail(operation, "not-found", said ?? "ClickUp has nothing at that address.");
    }
    return yield* fail(operation, "failed", said ?? `ClickUp returned HTTP ${response.status}.`);
  });

  const send = Effect.fn("ClickUpApi.send")(function* <S extends Schema.Top>(
    operation: string,
    schema: S,
    request: {
      readonly method: "GET" | "POST" | "PUT";
      readonly path: string;
      readonly query?: Query;
      readonly body?: unknown;
      readonly credential?: IssueTrackerCredential | undefined;
    },
  ): Effect.fn.Return<S["Type"], IssueTrackerError, S["DecodingServices"]> {
    yield* Effect.annotateCurrentSpan({ "clickup.operation": operation });
    const credential = request.credential ?? (yield* storedToken(operation));
    const token = credential.token.trim();
    if (token.length === 0) {
      return yield* fail(operation, "unauthenticated", "Enter a ClickUp personal API token.");
    }
    const base = HttpClientRequest.make(request.method)(`${ORIGIN}${request.path}`, {
      urlParams: Object.entries(request.query ?? {}).flatMap(([key, value]) =>
        value === undefined
          ? []
          : typeof value === "object"
            ? value.map((item) => [key, item] as const)
            : [[key, String(value)] as const],
      ),
    }).pipe(HttpClientRequest.acceptJson, HttpClientRequest.setHeader("authorization", token));
    const unreachable = (cause: unknown) =>
      fail(operation, "failed", "ClickUp could not be reached.", { cause });
    // The deadline covers the body too: a server can send its headers and then stall.
    return yield* Effect.gen(function* () {
      const response = yield* httpClient
        .execute(
          request.body === undefined
            ? base
            : base.pipe(HttpClientRequest.bodyJsonUnsafe(request.body)),
        )
        .pipe(Effect.mapError(unreachable));
      if (response.status < 200 || response.status >= 300) {
        return yield* refusal(operation, response);
      }
      if (response.status === 204) return undefined as S["Type"];
      return yield* HttpClientResponse.schemaBodyJson(schema)(response).pipe(
        Effect.mapError((cause) =>
          fail(operation, "failed", "ClickUp returned an unexpected body.", { cause }),
        ),
      );
    }).pipe(
      Effect.timeout(REQUEST_TIMEOUT),
      Effect.mapError((error) => (Cause.isTimeoutError(error) ? unreachable(error) : error)),
    );
  });

  const taskQuery = (team: string, key: string): Query =>
    isCustomId(key) ? { custom_task_ids: true, team_id: team } : {};
  const taskPath = (key: string) => `/task/${encodeURIComponent(key)}`;

  const user: ClickUpApi["Service"]["user"] = Effect.fn("ClickUpApi.user")(function* (credential) {
    const body = yield* send("user", Schema.Struct({ user: User }), {
      method: "GET",
      path: "/user",
      credential,
    });
    return body.user;
  });

  const teams: ClickUpApi["Service"]["teams"] = Effect.fn("ClickUpApi.teams")(
    function* (credential) {
      const body = yield* send(
        "teams",
        Schema.Struct({
          teams: Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String })),
        }),
        { method: "GET", path: "/team", credential },
      );
      return body.teams;
    },
  );

  const teamTasks: ClickUpApi["Service"]["teamTasks"] = Effect.fn("ClickUpApi.teamTasks")(
    function* (team, query) {
      const body = yield* send("teamTasks", Schema.Struct({ tasks: Schema.Array(Task) }), {
        method: "GET",
        path: `/team/${encodeURIComponent(team)}/task`,
        query,
      });
      return body.tasks;
    },
  );

  const task: ClickUpApi["Service"]["task"] = (team, key) =>
    send("task", Task, {
      method: "GET",
      path: taskPath(key),
      query: { ...taskQuery(team, key), include_markdown_description: true },
    });

  const listStatuses: ClickUpApi["Service"]["listStatuses"] = Effect.fn("ClickUpApi.listStatuses")(
    function* (listId) {
      const body = yield* send("listStatuses", Schema.Struct({ statuses: Schema.Array(Status) }), {
        method: "GET",
        path: `/list/${encodeURIComponent(listId)}`,
      });
      return body.statuses;
    },
  );

  const comments: ClickUpApi["Service"]["comments"] = Effect.fn("ClickUpApi.comments")(
    function* (team, key, before) {
      const body = yield* send("comments", Schema.Struct({ comments: Schema.Array(Comment) }), {
        method: "GET",
        path: `${taskPath(key)}/comment`,
        query: {
          ...taskQuery(team, key),
          ...(before === undefined ? {} : { start: before.start, start_id: before.startId }),
        },
      });
      return body.comments;
    },
  );

  const addComment: ClickUpApi["Service"]["addComment"] = Effect.fn("ClickUpApi.addComment")(
    function* (team, key, text) {
      yield* send("addComment", Schema.Unknown, {
        method: "POST",
        path: `${taskPath(key)}/comment`,
        query: taskQuery(team, key),
        body: { comment_text: text, notify_all: false },
      });
    },
  );

  const setStatus: ClickUpApi["Service"]["setStatus"] = Effect.fn("ClickUpApi.setStatus")(
    function* (team, key, status) {
      yield* send("setStatus", Schema.Unknown, {
        method: "PUT",
        path: taskPath(key),
        query: taskQuery(team, key),
        body: { status },
      });
    },
  );

  return ClickUpApi.of({
    user,
    teams,
    teamTasks,
    task,
    listStatuses,
    comments,
    addComment,
    setStatus,
  });
});

export const layer = Layer.effect(ClickUpApi, make);
