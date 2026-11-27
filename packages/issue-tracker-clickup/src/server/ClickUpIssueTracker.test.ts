import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { HttpClient, HttpClientResponse } from "effect/http";
import type {
  IssueTrackerCredential,
  StandaloneIssueTrackerApi,
} from "@t3tools/source-control-core/server/IssueTracker";
import * as IssueTrackerHost from "@t3tools/source-control-core/server/IssueTrackerHost";

import * as ClickUpApi from "./ClickUpApi.ts";
import * as ClickUpIssueTracker from "./ClickUpIssueTracker.ts";

const STORED: IssueTrackerCredential = { token: "pk_stored", fields: {} };

const user = (id: number, username: string) => ({
  id,
  username,
  email: `${username.toLowerCase()}@acme.test`,
  profilePicture: `https://avatars.test/${id}`,
});
const JULIUS = user(1, "Julius");
const THEO = user(2, "Theo");

const OPEN = { status: "to do", type: "open" };
const REVIEW = { status: "in review", type: "custom" };
const DONE = { status: "done", type: "done" };
const CLOSED = { status: "closed", type: "closed" };

const task = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  custom_id: null,
  name: `Task ${id}`,
  status: OPEN,
  date_created: "1782900000000",
  date_updated: "1782986400000",
  date_closed: null,
  creator: JULIUS,
  assignees: [THEO],
  watchers: [JULIUS],
  tags: [{ name: "bug" }],
  list: { id: "list1" },
  team_id: "9001",
  ...extra,
});

interface Seen {
  readonly method: string;
  readonly path: string;
  readonly query: URLSearchParams;
  readonly authorization: string | undefined;
  readonly body: unknown;
}

/** Answers each request by `METHOD /path`, the way ClickUp would. */
function fakeClickUp(
  answers: Record<string, (seen: Seen) => unknown>,
  stored: IssueTrackerCredential | null = STORED,
) {
  const requests: Seen[] = [];
  const http = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.sync(() => {
        const url = new URL(request.url);
        for (const [key, value] of request.urlParams.params) {
          if (typeof value === "string") url.searchParams.append(key, value);
        }
        const body = request.body;
        const seen: Seen = {
          method: request.method,
          path: url.pathname.replace("/api/v2", ""),
          query: url.searchParams,
          authorization: request.headers.authorization,
          body: body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(body.body)) : null,
        };
        expect(url.origin).toBe("https://api.clickup.com");
        requests.push(seen);
        const answer = answers[`${seen.method} ${seen.path}`];
        const answered = answer?.(seen);
        const response =
          answered instanceof Response
            ? answered
            : answer === undefined
              ? Response.json({ err: `No answer for ${seen.path}` }, { status: 400 })
              : Response.json(answered ?? {});
        return HttpClientResponse.fromWeb(request, response);
      }),
    ),
  );
  const host = Layer.succeed(
    IssueTrackerHost.IssueTrackerHost,
    IssueTrackerHost.IssueTrackerHost.of({
      credentials: { get: () => Effect.succeed(Option.fromNullishOr(stored)) },
    }),
  );
  const tracker = ClickUpIssueTracker.make.pipe(
    Effect.map(
      (api) =>
        api as StandaloneIssueTrackerApi &
          Required<Pick<StandaloneIssueTrackerApi, "comment" | "setState">>,
    ),
    Effect.provide(ClickUpApi.layer.pipe(Layer.provide(Layer.merge(http, host)))),
  );
  return { tracker, requests };
}

const target = { cwd: "/w/web", host: "app.clickup.com", scope: "9001" };
const listInput = {
  ...target,
  state: "all",
  involvement: "all",
  viewer: "Julius",
  limit: 30,
  sort: "created",
} as const;

describe("ClickUpIssueTracker", () => {
  it.effect("probes a credential with the bare token and lists its workspaces", () =>
    Effect.gen(function* () {
      const { tracker, requests } = fakeClickUp(
        {
          "GET /user": () => ({ user: JULIUS }),
          "GET /team": () => ({ teams: [{ id: "9001", name: "Acme" }] }),
        },
        null,
      );
      const api = yield* tracker;
      expect(yield* api.probeCredential({ token: "pk_new", fields: {} })).toEqual({
        account: "Julius",
        scopes: [{ key: "9001", name: "Acme" }],
      });
      expect(requests.map((request) => request.authorization)).toEqual(["pk_new", "pk_new"]);
    }),
  );

  it.effect("pages workspace tasks, filtering by name, state and tags", () =>
    Effect.gen(function* () {
      const pages: Record<string, ReadonlyArray<unknown>> = {
        "0": [
          ...Array.from({ length: 98 }, (_, index) => task(`x${index}`, { name: "Other" })),
          task("a1", { name: "Fix login", custom_id: "ENG-1", status: DONE }),
          task("a2", { name: "Fix login again", status: CLOSED, date_closed: "1783000000000" }),
        ],
        "1": [task("a3", { name: "fix LOGIN third", status: REVIEW })],
      };
      const { tracker, requests } = fakeClickUp({
        "GET /team/9001/task": ({ query }) => ({ tasks: pages[query.get("page") ?? ""] ?? [] }),
      });
      const api = yield* tracker;
      const input = { ...listInput, query: "login", labels: ["bug"], limit: 2 };
      const first = yield* api.listIssues(input);
      expect(first.items.map((item) => item.key)).toEqual(["ENG-1", "a2"]);
      expect(first.nextCursor).toBe("1:0");
      expect(first.items[0]).toEqual({
        key: "ENG-1",
        displayKey: "ENG-1",
        title: "Fix login",
        url: "https://app.clickup.com/t/9001/ENG-1",
        author: { login: "Julius", name: "Julius", avatarUrl: "https://avatars.test/1" },
        state: { category: "closed", name: "done" },
        createdAt: "2026-07-01T10:00:00.000Z",
        updatedAt: "2026-07-02T10:00:00.000Z",
        closedAt: null,
        assignees: [{ login: "Theo", name: "Theo", avatarUrl: "https://avatars.test/2" }],
        labels: [{ name: "bug", color: null }],
        commentCount: 0,
      });
      expect(first.items[1]?.closedAt).toBe("2026-07-02T13:46:40.000Z");
      const sent = requests[0]!.query;
      expect(sent.get("order_by")).toBe("created");
      expect(sent.get("include_closed")).toBe("true");
      expect(sent.getAll("tags[]")).toEqual(["bug"]);

      const second = yield* api.listIssues({ ...input, cursor: first.nextCursor! });
      expect(second).toMatchObject({ items: [{ key: "a3" }], nextCursor: null });

      const open = yield* api.listIssues({ ...input, state: "open", limit: 10 });
      expect(open.items.map((item) => item.key)).toEqual(["a3"]);
      expect(requests.at(-1)!.query.has("include_closed")).toBe(false);
    }),
  );

  it.effect("narrows to the viewer's tasks on ClickUp's side", () =>
    Effect.gen(function* () {
      const { tracker, requests } = fakeClickUp({
        "GET /user": () => ({ user: THEO }),
        "GET /team/9001/task": () => ({ tasks: [task("a1")] }),
      });
      const api = yield* tracker;
      const page = yield* api.listIssues({
        ...listInput,
        involvement: "assigned",
        viewer: "Theo",
        sort: "updated",
      });
      expect(page.items).toHaveLength(1);
      const sent = requests.at(-1)!.query;
      expect(sent.getAll("assignees[]")).toEqual(["2"]);
      expect(sent.get("order_by")).toBe("updated");
    }),
  );

  it.effect("reads a task by custom id with its list's statuses and comments", () =>
    Effect.gen(function* () {
      const { tracker, requests } = fakeClickUp({
        "GET /user": () => ({ user: JULIUS }),
        "GET /task/ENG-7": () =>
          task("abc7", { custom_id: "ENG-7", markdown_description: "**Body**" }),
        "GET /task/ENG-7/comment": () => ({
          comments: Array.from({ length: 25 }, (_, index) => ({
            id: `c${index}`,
            comment_text: `Comment ${index}`,
            user: THEO,
            date: String(1782990000000 - index),
          })),
        }),
        "GET /list/list1": () => ({ statuses: [OPEN, REVIEW, CLOSED] }),
      });
      const api = yield* tracker;
      const detail = yield* api.getIssue({ ...target, key: "ENG-7" });
      expect(detail).toMatchObject({
        key: "ENG-7",
        body: "**Body**",
        viewer: "Julius",
        states: [
          { category: "open", name: "to do" },
          { category: "open", name: "in review" },
          { category: "closed", name: "closed" },
        ],
        commentsCursor: "1782989999976:c24",
      });
      expect(detail.comments[0]).toEqual({
        id: "c0",
        author: { login: "Theo", name: "Theo", avatarUrl: "https://avatars.test/2" },
        body: "Comment 0",
        createdAt: "2026-07-02T11:00:00.000Z",
        url: null,
      });
      const read = requests.find((request) => request.path === "/task/ENG-7")!.query;
      expect(read.get("custom_task_ids")).toBe("true");
      expect(read.get("team_id")).toBe("9001");
    }),
  );

  it.effect("reads older comments from a cursor", () =>
    Effect.gen(function* () {
      const { tracker } = fakeClickUp({
        "GET /task/abc7/comment": ({ query }) => {
          expect(query.get("start")).toBe("1782989999976");
          expect(query.get("start_id")).toBe("c24");
          expect(query.has("custom_task_ids")).toBe(false);
          return { comments: [{ id: "c25", comment_text: "Old", user: null, date: "1" }] };
        },
      });
      const api = yield* tracker;
      const page = yield* api.getComments({ ...target, key: "abc7", cursor: "1782989999976:c24" });
      expect(page.nextCursor).toBeNull();
      expect(page.comments.map((comment) => comment.body)).toEqual(["Old"]);
    }),
  );

  it.effect("comments and moves a task to one of its list's statuses", () =>
    Effect.gen(function* () {
      const { tracker, requests } = fakeClickUp({
        "POST /task/abc7/comment": () => ({ id: "c1" }),
        "GET /task/abc7": () => task("abc7"),
        "GET /list/list1": () => ({ statuses: [OPEN, REVIEW, CLOSED] }),
        "PUT /task/abc7": () => task("abc7", { status: REVIEW }),
      });
      const api = yield* tracker;
      yield* api.comment({ ...target, key: "abc7", body: "Hello" });
      yield* api.setState({ ...target, key: "abc7", state: "In Review" });
      const writes = requests.filter((request) => request.method !== "GET");
      expect(writes.map((request) => [request.method, request.path, request.body])).toEqual([
        ["POST", "/task/abc7/comment", { comment_text: "Hello", notify_all: false }],
        ["PUT", "/task/abc7", { status: "in review" }],
      ]);

      const refused = yield* api
        .setState({ ...target, key: "abc7", state: "Shipped" })
        .pipe(Effect.flip);
      expect(refused.reason).toBe("failed");
    }),
  );

  it.effect("maps ClickUp's refusals to the tracker's failure reasons", () =>
    Effect.gen(function* () {
      const { tracker } = fakeClickUp({
        "GET /task/gone": () => Response.json({ err: "Task not found" }, { status: 404 }),
        "GET /task/locked": () =>
          Response.json({ err: "Token invalid", ECODE: "OAUTH_025" }, { status: 401 }),
        "GET /task/busy": () =>
          Response.json(
            { err: "Rate limit reached" },
            { status: 429, headers: { "X-RateLimit-Reset": "1783000000" } },
          ),
      });
      const api = yield* tracker;
      const read = (key: string) => api.getIssue({ ...target, key }).pipe(Effect.flip);
      expect(yield* read("gone")).toMatchObject({ reason: "not-found", detail: "Task not found" });
      expect(yield* read("locked")).toMatchObject({ reason: "unauthenticated" });
      expect(yield* read("busy")).toMatchObject({
        reason: "rate-limited",
        retryAt: 1783000000000,
      });

      const unconnected = fakeClickUp({}, null);
      const offline = yield* (yield* unconnected.tracker).getViewer(target).pipe(Effect.flip);
      expect(offline.reason).toBe("unauthenticated");
    }),
  );

  it("parses both task URL forms", () => {
    const parse = (url: string) => ClickUpIssueTracker.parseClickUpIssueUrl(new URL(url));
    expect(parse("https://app.clickup.com/t/86a1b2c3d")).toEqual({
      host: "app.clickup.com",
      workspace: "",
      scope: "",
      key: "86a1b2c3d",
    });
    expect(parse("https://app.clickup.com/t/9001/ENG-12")).toEqual({
      host: "app.clickup.com",
      workspace: "9001",
      scope: "9001",
      key: "ENG-12",
    });
    expect(parse("https://app.clickup.com/t/ENG-12")).toBeNull();
    expect(parse("https://app.clickup.com/9001/v/li/1")).toBeNull();
    expect(parse("http://app.clickup.com/t/86a1b2c3d")).toBeNull();
    expect(parse("https://evil.test/t/86a1b2c3d")).toBeNull();
  });
});
