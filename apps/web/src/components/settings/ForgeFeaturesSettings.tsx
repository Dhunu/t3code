// Forge: switch Forge's own UI features on or off, for every project or just this one.
import { FORGE_FEATURE_KEYS, type ForgeFeatureKey } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { Switch } from "../ui/switch";
import { SettingsRow, SettingsSection } from "./settingsLayout";
import {
  useScopedSettings,
  useScopedSettingsMixed,
  useUpdateScopedSettings,
} from "./useScopedSettings";

export function ForgeFeaturesSettings() {
  const gt = useGT();
  const copy: Record<ForgeFeatureKey, { title: string; description: string }> = {
    forgeContextMeter: {
      title: gt("Context meter"),
      description: gt("Ring beside the send button showing how full the context window is."),
    },
    forgeThreadModes: {
      title: gt("Working modes"),
      description: gt("Normal, Lazy and Teach me picker in the composer."),
    },
    forgeRecipes: {
      title: gt("Recipes"),
      description: gt("Saved prompts you run with /recipe."),
    },
    forgePromptRescue: {
      title: gt("Prompt rescue"),
      description: gt("After Stop, your last message goes back into the empty composer."),
    },
    forgeRunStats: {
      title: gt("Run stats"),
      description: gt("Tokens, time and tool calls under each finished reply."),
    },
    forgeMakeRule: {
      title: gt("Make this a rule"),
      description: gt("Button on your messages that saves them to CLAUDE.md or AGENTS.md."),
    },
    forgePlanStrip: {
      title: gt("Plan and agents strip"),
      description: gt("Live plan steps and subagents above the end of the timeline."),
    },
    forgeLeftOff: {
      title: gt("Where you left off"),
      description: gt("“Pick up” link to your last thread on the new-thread page."),
    },
    forgeLiveFileTree: {
      title: gt("Live file tree"),
      description: gt("Marks files the agent read or edited in the Files panel."),
    },
    forgeScreenshotButton: {
      title: gt("Screenshot button"),
      description: gt("Composer button that attaches a screenshot of your screen."),
    },
    forgeGitOsChip: {
      title: gt("GitHub account chip"),
      description: gt("Header chip showing which GitHub account this project pushes as."),
    },
  };
  return (
    <SettingsSection id="forge-features" title={gt("Forge features")}>
      {FORGE_FEATURE_KEYS.map((key) => (
        <ForgeFeatureRow key={key} feature={key} {...copy[key]} />
      ))}
    </SettingsSection>
  );
}

function ForgeFeatureRow({
  feature,
  title,
  description,
}: {
  readonly feature: ForgeFeatureKey;
  readonly title: string;
  readonly description: string;
}) {
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const mixed = useScopedSettingsMixed([feature]);
  return (
    <SettingsRow
      serverScoped
      settingKeys={[feature]}
      mixed={mixed}
      title={title}
      description={description}
      control={
        <Switch
          aria-label={title}
          mixed={mixed}
          checked={mixed ? false : settings[feature]}
          onCheckedChange={(enabled) => updateSettings({ [feature]: enabled })}
        />
      }
    />
  );
}
