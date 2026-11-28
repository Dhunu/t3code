import { FORGE_RECIPE_NAME_PATTERN, type ForgeRecipe } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { usePrimaryEnvironmentId } from "../../state/environments";
import { forgeRecipeDelete, forgeRecipeSave, useForgeRecipes } from "../../state/forgeRecipes";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { SettingsPageContainer, SettingsSection } from "./settingsLayout";

const EMPTY_DRAFT = { name: "", description: "", prompt: "" };

// Forge: saved prompts. Type /recipe in the composer to insert one.
export function RecipesSettingsPanel() {
  const gt = useGT();
  const environmentId = usePrimaryEnvironmentId();
  const { recipes, error, refresh } = useForgeRecipes(environmentId);
  const save = useAtomCommand(forgeRecipeSave);
  const remove = useAtomCommand(forgeRecipeDelete);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const name = draft.name.trim().toLowerCase();
  const nameValid = FORGE_RECIPE_NAME_PATTERN.test(name);

  const submit = async () => {
    if (environmentId === null || !nameValid || draft.prompt.trim() === "") return;
    setBusy(true);
    const result = await save({
      environmentId,
      input: { name, description: draft.description.trim() || null, prompt: draft.prompt },
    });
    setBusy(false);
    if (result._tag === "Success") {
      setDraft(EMPTY_DRAFT);
      refresh();
    }
  };
  const edit = (recipe: ForgeRecipe) =>
    setDraft({ name: recipe.name, description: recipe.description ?? "", prompt: recipe.prompt });
  const del = async (recipe: ForgeRecipe) => {
    if (environmentId === null) return;
    await remove({ environmentId, input: { name: recipe.name } });
    refresh();
  };

  return (
    <SettingsPageContainer>
      <SettingsSection id="recipes-edit" title={gt("Save a recipe")}>
        <form
          className="grid gap-3 px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="recipe-name">
              <T>Name</T>
            </Label>
            <Input
              id="recipe-name"
              value={draft.name}
              placeholder="remote-jobs"
              onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
            />
            {draft.name !== "" && !nameValid ? (
              <p className="text-xs text-destructive">
                <T>Use lowercase letters, numbers and dashes.</T>
              </p>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="recipe-description">
              <T>Description</T>
            </Label>
            <Input
              id="recipe-description"
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.currentTarget.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="recipe-prompt">
              <T>Prompt, with any notes to pin (schema, query hints)</T>
            </Label>
            <Textarea
              id="recipe-prompt"
              rows={6}
              value={draft.prompt}
              onChange={(event) => setDraft({ ...draft, prompt: event.currentTarget.value })}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !nameValid || draft.prompt.trim() === ""}>
              <T>Save recipe</T>
            </Button>
            {draft === EMPTY_DRAFT ? null : (
              <Button type="button" variant="ghost" onClick={() => setDraft(EMPTY_DRAFT)}>
                <T>Clear</T>
              </Button>
            )}
          </div>
        </form>
      </SettingsSection>
      <SettingsSection id="recipes-list" title={gt("Your recipes")}>
        {error === null ? null : <p className="px-4 py-3 text-sm text-destructive">{error}</p>}
        {recipes === null ? null : recipes.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted-foreground">
            <T>No recipes yet. Saved ones appear in the composer under /recipe.</T>
          </p>
        ) : (
          recipes.map((recipe) => (
            <div
              key={recipe.name}
              className="flex items-start gap-3 border-b px-4 py-3 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm">/recipe:{recipe.name}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {recipe.description ?? recipe.prompt}
                </div>
              </div>
              <Button size="xs" variant="outline" onClick={() => edit(recipe)}>
                <T>Edit</T>
              </Button>
              <Button size="xs" variant="ghost" onClick={() => void del(recipe)}>
                <T>Delete</T>
              </Button>
            </div>
          ))
        )}
      </SettingsSection>
    </SettingsPageContainer>
  );
}
