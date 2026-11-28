import { describe, expect, it } from "@effect/vitest";

import { parseThreadModes } from "./threadModes.ts";

describe("parseThreadModes", () => {
  it("keeps known modes and drops anything else", () => {
    expect(parseThreadModes('{"a":"lazy","b":"teach","c":"normal","d":"weird"}')).toEqual({
      a: "lazy",
      b: "teach",
    });
  });

  it("treats a broken file as no modes", () => {
    expect(parseThreadModes("{not json")).toEqual({});
  });
});
