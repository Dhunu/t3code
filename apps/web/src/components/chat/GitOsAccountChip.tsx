import type { EnvironmentId } from "@t3tools/contracts";
import { T, Var } from "gt-react";

import { useGitOsAccount } from "~/state/gitosAccount";
import { Badge } from "../ui/badge";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

// Forge: which GitHub account this project pushes as, per GitOS, so a wrong-account push is visible first.
export function GitOsAccountChip(props: { environmentId: EnvironmentId; cwd: string | null }) {
  const account = useGitOsAccount(props.environmentId, props.cwd);
  if (account === null) return null;
  return (
    <SharedTooltipTrigger
      render={<Badge variant="outline" size="sm" className="shrink-0" />}
      label={
        <T>
          GitOS pushes this project as <Var>{account.email ?? account.login}</Var>.{" "}
          <Var>{account.reason ?? ""}</Var>
        </T>
      }
    >
      @{account.login}
    </SharedTooltipTrigger>
  );
}
