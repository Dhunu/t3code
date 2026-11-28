import { createFileRoute } from "@tanstack/react-router";
import { TwikTrackerPage } from "../components/forge/TwikTrackerPage";

export const Route = createFileRoute("/_chat/twik")({ component: TwikTrackerPage });
