import type { ForgeSpace, ForgeSpaces } from "@t3tools/contracts/settings";

/** Scope menu values for Forge's Work and Personal spaces. */
export const FORGE_SPACE_ITEM_VALUES = {
  work: "forge-space:work",
  personal: "forge-space:personal",
} as const satisfies Record<ForgeSpace, string>;

export function forgeSpaceOfItemValue(value: string): ForgeSpace | null {
  if (value === FORGE_SPACE_ITEM_VALUES.work) return "work";
  if (value === FORGE_SPACE_ITEM_VALUES.personal) return "personal";
  return null;
}

const sameKeys = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key) => b.includes(key));

/** The saved space whose projects are exactly the current scope, if any. */
export function forgeSpaceOfScope(
  scopeKeys: readonly string[],
  spaces: ForgeSpaces,
): ForgeSpace | null {
  if (scopeKeys.length === 0) return null;
  if (sameKeys(scopeKeys, spaces.work)) return "work";
  if (sameKeys(scopeKeys, spaces.personal)) return "personal";
  return null;
}

/** The space the toggle shortcut moves to: the other one, else Work; null when neither is saved. */
export function nextForgeSpace(
  scopeKeys: readonly string[],
  spaces: ForgeSpaces,
): { readonly space: ForgeSpace; readonly keys: readonly string[] } | null {
  const order: readonly ForgeSpace[] =
    forgeSpaceOfScope(scopeKeys, spaces) === "work" ? ["personal", "work"] : ["work", "personal"];
  const space = order.find((candidate) => spaces[candidate].length > 0);
  return space === undefined ? null : { space, keys: spaces[space] };
}
