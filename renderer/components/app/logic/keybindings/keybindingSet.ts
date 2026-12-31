import { detectKeybindingConflicts, resolveKeybindings } from "@shared/keybindings/resolve";
import type { KeybindingPlatform, KeybindingsFile } from "@shared/types/keybindings/keybindings.types";
import { detectRendererPlatform } from "@/components/app/logic/windowPlatform";
import type { KeybindingSet } from "@/components/app/types/keybindings.types";

export function buildKeybindingSet(file: KeybindingsFile, platform: KeybindingPlatform): KeybindingSet {
  const bindings = resolveKeybindings(file, platform);
  return {
    platform,
    file,
    bindings,
    byId: new Map(bindings.map((binding) => [binding.commandId, binding])),
    conflicts: detectKeybindingConflicts(bindings, platform)
  };
}

/** The platform this renderer runs on, for resolving and labelling chords. */
export function detectKeybindingPlatform(): KeybindingPlatform {
  return detectRendererPlatform();
}
