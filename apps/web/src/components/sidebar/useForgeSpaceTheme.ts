// Forge: each sidebar space keeps its own theme. A theme picked while in a space is remembered
// for it; switching to that space later brings the theme back. Kept per device, like themes.
import { Schema } from "effect";
import { useEffect, useRef } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { setTheme, useTheme } from "../../hooks/useTheme";
import type { ForgeSpace } from "@t3tools/contracts/settings";

const SpaceThemes = Schema.Struct({
  work: Schema.NullOr(Schema.String),
  personal: Schema.NullOr(Schema.String),
});
const NO_SPACE_THEMES = { work: null, personal: null };

/** The theme to switch to when entering `space`, or null to keep the current one. */
export function spaceThemeOnEnter(
  saved: { readonly work: string | null; readonly personal: string | null },
  space: ForgeSpace,
  current: string,
): string | null {
  const theme = saved[space];
  return theme !== null && theme !== current ? theme : null;
}

export function useForgeSpaceTheme(space: ForgeSpace | null) {
  const { theme } = useTheme();
  const [saved, setSaved] = useLocalStorage("forge:space-themes", NO_SPACE_THEMES, SpaceThemes);
  const enteredSpace = useRef<ForgeSpace | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the theme lives outside React (localStorage + DOM); this mirrors the active space into it
  useEffect(() => {
    if (space === null) {
      enteredSpace.current = null;
      return;
    }
    if (enteredSpace.current !== space) {
      enteredSpace.current = space;
      const next = spaceThemeOnEnter(saved, space, theme);
      if (next !== null) {
        setTheme(next);
        return;
      }
    }
    if (saved[space] !== theme) setSaved({ ...saved, [space]: theme });
  }, [space, theme, saved, setSaved]);
}
