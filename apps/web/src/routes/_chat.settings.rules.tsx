import { createFileRoute } from "@tanstack/react-router";
import { RulesSettingsPanel } from "../components/settings/RulesSettingsPanel";

export const Route = createFileRoute("/_chat/settings/rules")({ component: RulesSettingsPanel });
