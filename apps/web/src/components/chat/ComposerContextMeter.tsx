// Forge: a ring beside the send button showing how full the thread's context window is.
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { useGT } from "gt-react";

import { formatContextWindowTokens } from "~/lib/contextWindow";
import { cn } from "~/lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

const RADIUS = 6;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function contextMeterTone(percent: number): "error" | "warning" | null {
  return percent >= 90 ? "error" : percent >= 80 ? "warning" : null;
}

export function ComposerContextMeter({ usage }: { readonly usage: ContextWindowSnapshot | null }) {
  const gt = useGT();
  if (usage === null || usage.usedPercentage === null || usage.maxTokens == null) return null;
  const percent = Math.round(Math.max(0, Math.min(100, usage.usedPercentage)));
  const tone = contextMeterTone(percent);
  const threshold = usage.autoCompactThreshold ?? null;
  const used = formatContextWindowTokens(usage.usedTokens);
  const max = formatContextWindowTokens(usage.maxTokens);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            role="meter"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={gt("Context window {percent}% full", { percent })}
            className={cn(
              "inline-flex h-7 items-center gap-1 px-1 text-muted-foreground text-xs tabular-nums",
              tone === "warning" && "text-warning",
              tone === "error" && "text-destructive",
            )}
          />
        }
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="2"
          />
          <circle
            cx="8"
            cy="8"
            r={RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
            transform="rotate(-90 8 8)"
          />
        </svg>
        <span className="@max-[480px]/composer-surface:hidden">{percent}%</span>
      </TooltipTrigger>
      <TooltipPopup>
        <div>{gt("Context: {used} of {max} tokens", { used, max })}</div>
        {threshold !== null && threshold > 0 ? (
          <div className="text-muted-foreground">
            {gt("Auto-compacts at {threshold}", {
              threshold: formatContextWindowTokens(threshold),
            })}
          </div>
        ) : null}
      </TooltipPopup>
    </Tooltip>
  );
}
