import { useAtomValue } from "@effect/atom-react";
import type { ForgeRulesFile } from "@t3tools/contracts";
import { T, useGT } from "gt-react";

import { useOpenInPreferredEditor } from "../../editorPreferences";
import { primaryServerConfigAtom } from "../../state/server";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { useForgeRules } from "../../state/forgeRules";
import { Button } from "../ui/button";
import { SettingsPageContainer, SettingsSection } from "./settingsLayout";

// Forge: every instruction and memory file agents read, in one place.
export function RulesSettingsPanel() {
  const gt = useGT();
  const environmentId = usePrimaryEnvironmentId();
  const { files, error } = useForgeRules(environmentId);
  const groups = [
    { id: "global", title: gt("Global rules") },
    { id: "project", title: gt("Repository rules") },
    { id: "memory", title: gt("Claude memory") },
  ] as const;
  return (
    <SettingsPageContainer>
      {error === null ? null : <p className="text-sm text-destructive">{error}</p>}
      {files === null ? (
        <p className="text-sm text-muted-foreground" role="status">
          <T>Reading rules and memory…</T>
        </p>
      ) : (
        groups.map((group) => {
          const inGroup = files.filter((file) => file.group === group.id);
          return inGroup.length === 0 ? null : (
            <SettingsSection key={group.id} id={`rules-${group.id}`} title={group.title}>
              {inGroup.map((file) => (
                <RulesFileRow key={file.path} file={file} />
              ))}
            </SettingsSection>
          );
        })
      )}
    </SettingsPageContainer>
  );
}

function RulesFileRow({ file }: { readonly file: ForgeRulesFile }) {
  const environmentId = usePrimaryEnvironmentId();
  const serverConfig = useAtomValue(primaryServerConfigAtom);
  const availableEditors = serverConfig?.availableEditors ?? [];
  const openInEditor = useOpenInPreferredEditor(environmentId, availableEditors);
  return (
    <details className="group border-b px-4 py-3 last:border-b-0">
      <summary className="flex cursor-pointer items-center gap-3 text-sm">
        <span className="min-w-0 flex-1 truncate">{file.title}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {file.modifiedAt?.slice(0, 10)}
        </span>
        <Button
          size="xs"
          variant="outline"
          disabled={availableEditors.length === 0}
          onClick={(event) => {
            event.preventDefault();
            void openInEditor(file.path);
          }}
        >
          <T>Open</T>
        </Button>
      </summary>
      <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap font-mono text-xs text-muted-foreground">
        {file.content}
      </pre>
    </details>
  );
}
