// Forge: a thread's working mode. Lazy keeps changes minimal; Teach me explains as it goes.
import type { EnvironmentId, ForgeThreadMode } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { FeatherIcon, GraduationCapIcon, SlidersHorizontalIcon } from "lucide-react";

import { forgeThreadModeSet, useForgeThreadMode } from "../../state/forgeThreadModes";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../ui/menu";

const MODE_ICONS = {
  normal: SlidersHorizontalIcon,
  lazy: FeatherIcon,
  teach: GraduationCapIcon,
} as const;

export function ComposerModePicker({
  environmentId,
  threadId,
}: {
  readonly environmentId: EnvironmentId;
  readonly threadId: string | null;
}) {
  const gt = useGT();
  const { mode, refresh } = useForgeThreadMode(environmentId, threadId);
  const setMode = useAtomCommand(forgeThreadModeSet);
  if (threadId === null) return null;
  const labels: Record<ForgeThreadMode, string> = {
    normal: gt("Normal", { $context: "thread working mode" }),
    lazy: gt("Lazy: smallest change that works", { $context: "thread working mode" }),
    teach: gt("Teach me: explain as it goes", { $context: "thread working mode" }),
  };
  const Icon = MODE_ICONS[mode];
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant={mode === "normal" ? "ghost" : "secondary"}
            size="icon-sm"
            onPointerDown={(event) => event.preventDefault()}
            aria-label={gt("Working mode: {mode}", { mode: labels[mode] })}
          />
        }
      >
        <Icon />
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={mode}
          onValueChange={(value) =>
            void setMode({
              environmentId,
              input: { threadId, mode: value as ForgeThreadMode },
            }).then(refresh)
          }
        >
          {(["normal", "lazy", "teach"] as const).map((value) => {
            const ItemIcon = MODE_ICONS[value];
            return (
              <MenuRadioItem key={value} value={value} closeOnClick>
                <span className="flex items-center gap-1.5">
                  <ItemIcon className="size-3.5" aria-hidden="true" />
                  {labels[value]}
                </span>
              </MenuRadioItem>
            );
          })}
        </MenuRadioGroup>
        <p className="px-2 pt-1 pb-1.5 text-muted-foreground text-xs">
          <T>Applies to this thread's next messages, for any model.</T>
        </p>
      </MenuPopup>
    </Menu>
  );
}
