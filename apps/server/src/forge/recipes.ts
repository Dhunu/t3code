// Forge: recipes are saved prompts, one `<name>.md` per recipe in `<Forge home>/recipes`, with an
// optional `description:` front-matter line. Plain files, so they can be edited outside Forge too.
import {
  FORGE_RECIPE_NAME_PATTERN,
  type ForgeRecipe,
  type ForgeRecipeSaveInput,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import * as ServerConfig from "../config.ts";

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n?/;

export function parseRecipe(name: string, path: string, text: string): ForgeRecipe {
  const match = FRONT_MATTER.exec(text);
  const description =
    match?.[1]
      ?.split("\n")
      .find((line) => line.startsWith("description:"))
      ?.slice("description:".length)
      .trim() || null;
  return { name, description, prompt: (match ? text.slice(match[0].length) : text).trim(), path };
}

export function formatRecipe(input: Pick<ForgeRecipeSaveInput, "description" | "prompt">): string {
  const description = input.description?.replaceAll("\n", " ").trim();
  return `${description ? `---\ndescription: ${description}\n---\n` : ""}${input.prompt.trim()}\n`;
}

const recipesDir = Effect.fn("forgeRecipes.dir")(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const path = yield* Path.Path;
  return path.join(config.baseDir, "recipes");
});

// The schema already checks names; this guards the filesystem path itself.
const recipeFile = Effect.fn("forgeRecipes.file")(function* (name: string) {
  if (!FORGE_RECIPE_NAME_PATTERN.test(name)) return yield* Effect.die(`bad recipe name: ${name}`);
  const path = yield* Path.Path;
  return path.join(yield* recipesDir(), `${name}.md`);
});

export const listForgeRecipes = Effect.fn("listForgeRecipes")(
  function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const dir = yield* recipesDir();
    const names = yield* fs.readDirectory(dir).pipe(Effect.orElseSucceed(() => []));
    const recipes = yield* Effect.forEach(
      names.filter((file) => file.endsWith(".md")).toSorted(),
      (file) => {
        const name = file.slice(0, -3);
        const full = path.join(dir, file);
        return FORGE_RECIPE_NAME_PATTERN.test(name)
          ? fs.readFileString(full).pipe(
              Effect.map((text) => [parseRecipe(name, full, text)]),
              Effect.orElseSucceed((): Array<ForgeRecipe> => []),
            )
          : Effect.succeed([]);
      },
    );
    return recipes.flat();
  },
  Effect.orElseSucceed((): Array<ForgeRecipe> => []),
);

export const saveForgeRecipe = Effect.fn("saveForgeRecipe")(function* (
  input: ForgeRecipeSaveInput,
) {
  const fs = yield* FileSystem.FileSystem;
  const file = yield* recipeFile(input.name);
  yield* fs.makeDirectory(yield* recipesDir(), { recursive: true }).pipe(Effect.orDie);
  const text = formatRecipe(input);
  yield* fs.writeFileString(file, text).pipe(Effect.orDie);
  return parseRecipe(input.name, file, text);
});

export const deleteForgeRecipe = Effect.fn("deleteForgeRecipe")(function* (name: string) {
  const fs = yield* FileSystem.FileSystem;
  const file = yield* recipeFile(name);
  yield* fs.remove(file).pipe(Effect.ignore);
});
