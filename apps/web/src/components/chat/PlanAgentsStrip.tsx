// Forge: while a run is live, its plan progress and subagents in one expandable line.
import type { ScopedThreadRef } from "@t3tools/contracts";
import { T, useGT, Var } from "gt-react";
import { BotIcon, CheckIcon, CircleIcon, ListChecksIcon, LoaderIcon } from "lucide-react";

import { usePlanAgents } from "../../state/planAgents";

const STEP_ICON = { completed: CheckIcon, running: LoaderIcon, pending: CircleIcon } as const;

export function PlanAgentsStrip({ threadRef }: { readonly threadRef: ScopedThreadRef | null }) {
  const gt = useGT();
  const plan = usePlanAgents(threadRef);
  if (plan === null) return null;
  const done = plan.steps.filter((step) => step.status === "completed").length;
  const current = plan.steps.find((step) => step.status === "running") ?? null;
  const liveAgents = plan.agents.filter((agent) => agent.status !== "completed").length;
  return (
    <details className="mx-auto mb-2 w-full max-w-(--chat-content-max-width) rounded-md border border-border/60 px-2 py-1 text-xs text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
      <summary className="flex cursor-pointer items-center gap-1.5">
        {plan.steps.length > 0 ? (
          <>
            <ListChecksIcon aria-hidden="true" />
            <span className="tabular-nums">
              <T>
                Plan <Var>{done}</Var>/<Var>{plan.steps.length}</Var>
              </T>
            </span>
            {current === null ? null : (
              <span className="min-w-0 truncate text-foreground">· {current.text}</span>
            )}
          </>
        ) : null}
        {plan.agents.length > 0 ? (
          <span className="ms-auto flex shrink-0 items-center gap-1">
            <BotIcon aria-hidden="true" />
            {gt("{count, plural, one {# agent running} other {# agents running}}", {
              count: liveAgents,
            })}
          </span>
        ) : null}
      </summary>
      <ul className="mt-1.5 grid gap-1 pb-1">
        {plan.steps.map((step) => {
          const Icon = STEP_ICON[step.status];
          return (
            <li key={step.id} className="flex items-center gap-1.5">
              <Icon
                aria-hidden="true"
                className={
                  step.status === "running" ? "animate-spin motion-reduce:animate-none" : ""
                }
              />
              <span className={step.status === "completed" ? "line-through opacity-70" : ""}>
                {step.text}
              </span>
            </li>
          );
        })}
        {plan.agents.map((agent) => (
          <li key={agent.id} className="flex items-center gap-1.5">
            <BotIcon aria-hidden="true" />
            <span className="min-w-0 truncate text-foreground">{agent.title}</span>
            <span className="shrink-0">· {agent.progress ?? agent.status}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
