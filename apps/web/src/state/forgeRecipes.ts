import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@t3tools/client-runtime/state/runtime";
import { type EnvironmentId, type ForgeRecipe, WS_METHODS } from "@t3tools/contracts";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironmentQuery } from "./query";

// Forge: saved prompts from `<Forge home>/recipes`; the composer's / menu offers them.
const forgeRecipes = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:forge:recipes",
  tag: WS_METHODS.forgeRecipesList,
  staleTimeMs: 30_000,
  idleTtlMs: 5 * 60_000,
});

export const forgeRecipeSave = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:forge:recipe-save",
  tag: WS_METHODS.forgeRecipeSave,
});

export const forgeRecipeDelete = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:forge:recipe-delete",
  tag: WS_METHODS.forgeRecipeDelete,
});

export function useForgeRecipes(environmentId: EnvironmentId | null): {
  readonly recipes: ReadonlyArray<ForgeRecipe> | null;
  readonly error: string | null;
  readonly refresh: () => void;
} {
  const query = useEnvironmentQuery(
    environmentId === null ? null : forgeRecipes({ environmentId, input: {} }),
  );
  return { recipes: query.data, error: query.error, refresh: query.refresh };
}

/** Recipes whose name or description contains every word of the query. */
export function matchForgeRecipes(
  recipes: ReadonlyArray<ForgeRecipe>,
  query: string,
): ReadonlyArray<ForgeRecipe> {
  const words = query.replace(/^\/+/, "").toLowerCase().split(/\s+/).filter(Boolean);
  return recipes.filter((recipe) => {
    const haystack = `recipe:${recipe.name} ${recipe.description ?? ""}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
