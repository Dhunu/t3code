// Forge "Make this a rule": turn a correction you typed into a one-line rule agents keep reading.
import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { BookPlusIcon } from "lucide-react";
import { useState } from "react";

import { forgeRuleAppend } from "../../state/forgeLearnedRules";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Textarea } from "../ui/textarea";
import { toastManager } from "../ui/toast";

type Target = "project:CLAUDE.md" | "project:AGENTS.md" | "global:CLAUDE.md" | "global:AGENTS.md";

/** First line of the message, trimmed to a rule-sized sentence. */
export function draftRuleFromMessage(text: string): string {
  const line =
    text
      .trim()
      .split("\n")
      .find((candidate) => candidate.trim() !== "") ?? "";
  return line.length > 240 ? `${line.slice(0, 237).trimEnd()}…` : line.trim();
}

export function MakeRuleButton({
  environmentId,
  text,
  cwd,
}: {
  readonly environmentId: EnvironmentId;
  readonly text: string;
  readonly cwd: string | undefined;
}) {
  const gt = useGT();
  const append = useAtomCommand(forgeRuleAppend);
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState("");
  const [target, setTarget] = useState<Target>(cwd ? "project:CLAUDE.md" : "global:CLAUDE.md");
  const targets: ReadonlyArray<{ value: Target; label: string }> = [
    ...(cwd
      ? ([
          { value: "project:CLAUDE.md", label: gt("This repo · CLAUDE.md") },
          { value: "project:AGENTS.md", label: gt("This repo · AGENTS.md") },
        ] as const)
      : []),
    { value: "global:CLAUDE.md", label: gt("Everywhere · Claude") },
    { value: "global:AGENTS.md", label: gt("Everywhere · Codex") },
  ];
  const save = async () => {
    const [scope, file] = target.split(":") as ["project" | "global", "CLAUDE.md" | "AGENTS.md"];
    const result = await append({
      environmentId,
      input: { scope, file, cwd: scope === "project" ? (cwd ?? null) : null, text: rule },
    });
    if (result._tag === "Success") {
      setOpen(false);
      toastManager.add({
        type: "success",
        title: gt("Rule saved"),
        description: result.value.path,
      });
    }
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setRule(draftRuleFromMessage(text));
        setOpen(next);
      }}
    >
      <PopoverTrigger
        aria-label={gt("Make this a rule")}
        render={<Button type="button" size="xs" variant="ghost-muted" />}
      >
        <BookPlusIcon className="size-3" />
      </PopoverTrigger>
      {open ? (
        <PopoverPopup side="top" align="end" className="w-80">
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (rule.trim() !== "") void save();
            }}
          >
            <p className="font-medium text-sm">
              <T>Make this a rule</T>
            </p>
            <Textarea
              rows={3}
              value={rule}
              aria-label={gt("Rule")}
              onChange={(event) => setRule(event.currentTarget.value)}
            />
            <div className="grid gap-1 text-xs">
              {targets.map((option) => (
                <label key={option.value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="rule-target"
                    checked={target === option.value}
                    onChange={() => setTarget(option.value)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <Button type="submit" size="sm" disabled={rule.trim() === ""}>
              <T>Save rule</T>
            </Button>
          </form>
        </PopoverPopup>
      ) : null}
    </Popover>
  );
}
