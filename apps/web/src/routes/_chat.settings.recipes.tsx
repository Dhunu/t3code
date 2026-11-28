import { createFileRoute } from "@tanstack/react-router";
import { RecipesSettingsPanel } from "../components/settings/RecipesSettingsPanel";

export const Route = createFileRoute("/_chat/settings/recipes")({
  component: RecipesSettingsPanel,
});
