import type { IconName } from "./icon.types";

export type HelpTopicId = "connect-computer" | "privacy" | "home-screen";

export interface HelpItem {
  title: string;
  text: string;
}

export interface HelpPoint extends HelpItem {
  icon: IconName;
}

export type HelpBody =
  | { kind: "steps"; steps: readonly HelpItem[] }
  | { kind: "points"; points: readonly HelpPoint[] };

/** One explanatory page, kept out of the settings it explains. */
export interface HelpPage {
  title: string;
  intro: string;
  body: HelpBody;
}
