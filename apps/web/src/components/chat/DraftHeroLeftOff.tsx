// Forge: under "What should we build in X?", a link back to the project's latest thread.
import type { ScopedProjectRef } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useNavigate } from "@tanstack/react-router";
import { T, useMessages, Var } from "gt-react";
import { HistoryIcon } from "lucide-react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { useThreadShellsForProjectRefs } from "~/state/entities";
import { buildThreadRouteParams } from "~/threadRoutes";
import { formatRelativeTimeLabel } from "~/timestampFormat";

const NO_REFS: ReadonlyArray<ScopedProjectRef> = [];

type LeftOffCandidate = Pick<
  EnvironmentThreadShell,
  "archivedAt" | "latestUserMessageAt" | "updatedAt"
>;

/** The thread you last wrote in, ignoring archived threads. */
export function pickLeftOffThread<T extends LeftOffCandidate>(threads: ReadonlyArray<T>): T | null {
  let best: T | null = null;
  let bestAt = -Infinity;
  for (const thread of threads) {
    if (thread.archivedAt !== null) continue;
    const at = Date.parse(thread.latestUserMessageAt ?? thread.updatedAt);
    if (Number.isFinite(at) && at > bestAt) {
      best = thread;
      bestAt = at;
    }
  }
  return best;
}

export function DraftHeroLeftOff({ projectRef }: { readonly projectRef: ScopedProjectRef | null }) {
  const m = useMessages();
  const navigate = useNavigate();
  const nowMinute = useNowMinute();
  const threads = useThreadShellsForProjectRefs(projectRef === null ? NO_REFS : [projectRef]);
  const thread = pickLeftOffThread(threads);
  if (thread === null) return null;
  const when = formatRelativeTimeLabel(
    thread.latestUserMessageAt ?? thread.updatedAt,
    // nowMinute is UTC "YYYY-MM-DDTHH:mm"; without the Z it would parse as local time.
    Date.parse(`${nowMinute}:00Z`),
    m,
  );
  const pr = thread.pullRequests.at(-1) ?? null;
  return (
    <button
      type="button"
      className="mt-3 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-muted-foreground text-sm hover:bg-accent hover:text-foreground"
      onClick={() =>
        void navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
        })
      }
    >
      <HistoryIcon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">
        <T>
          Pick up <Var>{thread.title}</Var>
        </T>
      </span>
      {when === "" ? null : <span className="shrink-0 tabular-nums">· {when}</span>}
      {pr === null ? null : (
        <span className="shrink-0">
          <T>
            · PR #<Var>{pr.number}</Var>
          </T>
        </span>
      )}
    </button>
  );
}
