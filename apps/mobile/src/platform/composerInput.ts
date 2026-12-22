import type { ComposerInputPlatform } from "@/types/platform.types";

/** Native fields grow with their content and get no focus outline; the return key adds a line, as in every chat app. */
export const composerInput: ComposerInputPlatform = {
  style: {},
  fitHeight: () => undefined,
  sendsOnEnter: () => false
};
