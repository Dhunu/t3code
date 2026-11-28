import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@t3tools/client-runtime/state/runtime";
import { type EnvironmentId, type ForgeThreadMode, WS_METHODS } from "@t3tools/contracts";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironmentQuery } from "./query";

// Forge: per-thread working modes (Lazy, Teach me), kept by the server.
const forgeThreadModes = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:forge:thread-modes",
  tag: WS_METHODS.forgeThreadModes,
  staleTimeMs: 0,
  idleTtlMs: 5 * 60_000,
});

export const forgeThreadModeSet = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:forge:thread-mode-set",
  tag: WS_METHODS.forgeThreadModeSet,
});

export function useForgeThreadMode(
  environmentId: EnvironmentId | null,
  threadId: string | null,
): { readonly mode: ForgeThreadMode; readonly refresh: () => void } {
  const query = useEnvironmentQuery(
    environmentId === null || threadId === null
      ? null
      : forgeThreadModes({ environmentId, input: {} }),
  );
  return {
    mode: (threadId === null ? undefined : query.data?.[threadId]) ?? "normal",
    refresh: query.refresh,
  };
}
