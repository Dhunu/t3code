// Forge: which Forge UI features are on for the thread on screen (environment setting, then project override).
import { FORGE_FEATURE_KEYS, type ForgeFeatureKey } from "@t3tools/contracts";
import { createContext, type ReactNode, useContext } from "react";

type ForgeFeatures = Readonly<Record<ForgeFeatureKey, boolean>>;

const ALL_ON = Object.fromEntries(FORGE_FEATURE_KEYS.map((key) => [key, true])) as ForgeFeatures;

export const ForgeFeaturesContext = createContext<ForgeFeatures>(ALL_ON);

export function useForgeFeature(key: ForgeFeatureKey): boolean {
  return useContext(ForgeFeaturesContext)[key];
}

export function pickForgeFeatures(settings: ForgeFeatures): ForgeFeatures {
  return Object.fromEntries(FORGE_FEATURE_KEYS.map((key) => [key, settings[key]])) as ForgeFeatures;
}

/** Renders its children only while the feature is on, so their hooks don't run when it's off. */
export function ForgeFeatureGate({
  feature,
  children,
}: {
  readonly feature: ForgeFeatureKey;
  readonly children: ReactNode;
}): ReactNode {
  return useForgeFeature(feature) ? children : null;
}
