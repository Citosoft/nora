import type { ComposerInputPlatform } from "@/types/platform.types";

/** The composer card and search field show focus themselves, so the browser's own outline inside them is dropped. */
const withoutOutline = { outlineStyle: "none" };

export const composerInput: ComposerInputPlatform = {
  style: withoutOutline as ComposerInputPlatform["style"],
  /** A textarea never reports a smaller content height than its own height, so it is collapsed before measuring. */
  fitHeight(input) {
    if (!(input instanceof HTMLTextAreaElement)) return;
    input.style.height = "0px";
    input.style.height = `${input.scrollHeight}px`;
  },
  /** Enter sends where there is a mouse and keyboard; on touch screens it adds a line, as in the native apps. */
  sendsOnEnter: (event) => event.nativeEvent.key === "Enter" && !("shiftKey" in event.nativeEvent && event.nativeEvent.shiftKey)
    && !("isComposing" in event.nativeEvent && event.nativeEvent.isComposing) && window.matchMedia("(hover: hover) and (pointer: fine)").matches
};
