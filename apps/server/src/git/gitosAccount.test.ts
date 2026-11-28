import { describe, expect, it } from "@effect/vitest";

import { parseGitOsAccount } from "./gitosAccount.ts";

describe("parseGitOsAccount", () => {
  it("reads the login, email and reason", () => {
    expect(
      parseGitOsAccount("@Dhunu <me@example.com>\nFolder rule: ~/Personal\n/Users/me/Personal/x\n"),
    ).toEqual({ login: "Dhunu", email: "me@example.com", reason: "Folder rule: ~/Personal" });
  });
  it("is null for anything else", () => {
    expect(parseGitOsAccount("No accounts\n")).toBeNull();
    expect(parseGitOsAccount("")).toBeNull();
  });
});
