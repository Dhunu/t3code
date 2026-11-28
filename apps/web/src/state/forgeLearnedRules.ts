import { createEnvironmentRpcCommand } from "@t3tools/client-runtime/state/runtime";
import { WS_METHODS } from "@t3tools/contracts";

import { connectionAtomRuntime } from "../connection/runtime";

// Forge "Make this a rule": append a one-line rule to CLAUDE.md or AGENTS.md.
export const forgeRuleAppend = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:forge:rule-append",
  tag: WS_METHODS.forgeRuleAppend,
});
