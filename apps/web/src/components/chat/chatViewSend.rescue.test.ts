import { describe, expect, it } from "vite-plus/test";

import { DraftId, useComposerDraftStore } from "../../composerDraftStore";
import { rescueInterruptedPrompt } from "./chatViewSend";

const messages = [
  { id: "m1", role: "user" as const, text: "first" },
  { id: "a1", role: "assistant" as const, text: "reply" },
  { id: "m2", role: "user" as const, text: "fix the header" },
];

describe("rescueInterruptedPrompt", () => {
  it("puts the last typed message back into an empty composer", () => {
    const target = DraftId.make("rescue:empty");
    expect(rescueInterruptedPrompt(target, messages)).toBe(true);
    expect(useComposerDraftStore.getState().getComposerDraft(target)?.prompt).toBe(
      "fix the header",
    );
  });

  it("leaves a draft the user already started", () => {
    const target = DraftId.make("rescue:started");
    useComposerDraftStore.getState().setPrompt(target, "half typed");
    expect(rescueInterruptedPrompt(target, messages)).toBe(false);
    expect(useComposerDraftStore.getState().getComposerDraft(target)?.prompt).toBe("half typed");
  });
});
