import * as Effect from "effect/Effect";

import * as TwikCli from "./TwikCli.ts";
import * as TwikIssueTracker from "./TwikIssueTracker.ts";

/**
 * The Twik Tracker over its own CLI. Needs the platform ChildProcessSpawner, and the server's
 * `IssueTrackerHost` for the tracker folder saved in Settings.
 */
export const make = TwikIssueTracker.make.pipe(
  Effect.provideServiceEffect(TwikCli.TwikCli, TwikCli.make),
);
