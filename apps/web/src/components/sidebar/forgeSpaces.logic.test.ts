import { describe, expect, it } from "vite-plus/test";

import {
  FORGE_SPACE_ITEM_VALUES,
  forgeSpaceOfItemValue,
  forgeSpaceOfScope,
  nextForgeSpace,
} from "./forgeSpaces.logic";

const spaces = { work: ["env:reelax", "env:ads"], personal: ["env:twik"] };

describe("forge spaces", () => {
  it("maps menu values to spaces and nothing else", () => {
    expect(forgeSpaceOfItemValue(FORGE_SPACE_ITEM_VALUES.work)).toBe("work");
    expect(forgeSpaceOfItemValue(FORGE_SPACE_ITEM_VALUES.personal)).toBe("personal");
    expect(forgeSpaceOfItemValue("all")).toBeNull();
  });

  it("recognises a scope that matches a space in any order", () => {
    expect(forgeSpaceOfScope(["env:ads", "env:reelax"], spaces)).toBe("work");
    expect(forgeSpaceOfScope(["env:twik"], spaces)).toBe("personal");
    expect(forgeSpaceOfScope(["env:reelax"], spaces)).toBeNull();
    expect(forgeSpaceOfScope([], { work: [], personal: [] })).toBeNull();
  });

  it("toggles between saved spaces and starts at Work", () => {
    expect(nextForgeSpace([], spaces)).toEqual({ space: "work", keys: spaces.work });
    expect(nextForgeSpace(spaces.work, spaces)).toEqual({
      space: "personal",
      keys: spaces.personal,
    });
    expect(nextForgeSpace(spaces.personal, spaces)).toEqual({ space: "work", keys: spaces.work });
  });

  it("stays on the only saved space and gives up when none is saved", () => {
    const onlyWork = { work: ["env:reelax"], personal: [] };
    expect(nextForgeSpace(onlyWork.work, onlyWork)).toEqual({ space: "work", keys: onlyWork.work });
    expect(nextForgeSpace([], { work: [], personal: [] })).toBeNull();
  });
});
