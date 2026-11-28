import { T, useGT } from "gt-react";
import { CameraIcon } from "lucide-react";

import { dataUrlToFile } from "../../lib/imageCompression";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";

// Forge: attaches the newest macOS screenshot (from the last two hours) without a file picker.
export function ComposerScreenshotButton({
  addComposerAttachments,
}: {
  readonly addComposerAttachments: (files: File[]) => Promise<unknown>;
}) {
  const gt = useGT();
  const readLatestScreenshot = window.desktopBridge?.readLatestScreenshot;
  if (readLatestScreenshot === undefined) return null;
  const attachLatest = async () => {
    const shot = await readLatestScreenshot().catch(() => null);
    if (shot === null) {
      toastManager.add({
        type: "info",
        title: gt("No recent screenshot"),
        description: gt("Take one with Shift-Command-4, then try again."),
      });
      return;
    }
    await addComposerAttachments([dataUrlToFile(shot.dataUrl, shot.name, shot.mimeType)]);
  };
  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => void attachLatest()}
          aria-label={gt("Attach latest screenshot")}
        />
      }
      label={<T>Attach latest screenshot</T>}
    >
      <CameraIcon />
    </SharedTooltipTrigger>
  );
}
