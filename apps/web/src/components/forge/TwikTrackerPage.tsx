import { T, useGT } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";

import { isElectron } from "~/env";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbText,
} from "../WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "../WorkspacePageHeader";

// shortcut: the tracker's dev server address is fixed (`pnpm dev` in ~/Personal/twik-tracker); make it a setting if it moves.
const TWIK_TRACKER_URL = "http://localhost:3200";

// Forge: the Twik Tracker beside the sidebar, so Personal work and its task list share one window.
export function TwikTrackerPage() {
  const gt = useGT();
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} reserveNativeControls className="border-b">
          <WorkspaceBreadcrumb ariaLabel={gt("Twik Tracker breadcrumb")} className="flex-1">
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">
                <WorkspaceBreadcrumbText>
                  <T>Twik Tracker</T>
                </WorkspaceBreadcrumbText>
              </h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <Button
            size="sm"
            variant="outline"
            render={<a href={TWIK_TRACKER_URL} target="_blank" rel="noreferrer" />}
          >
            <ExternalLinkIcon />
            <T>Open in browser</T>
          </Button>
        </WorkspacePageHeader>
        <iframe
          title={gt("Twik Tracker")}
          src={TWIK_TRACKER_URL}
          className="min-h-0 flex-1 border-0 bg-background"
        />
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          <T>Blank? Start the tracker with pnpm dev in ~/Personal/twik-tracker.</T>
        </p>
      </div>
    </SidebarInset>
  );
}
