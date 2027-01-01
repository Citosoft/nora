import type { SFSymbol } from "sf-symbols-typescript";
import type { IconName } from "@/types/icon.types";

/** The SF Symbol iOS menus draw for each icon a menu option may use. */
export const menuSymbols = {
  "alarm-outline": "alarm",
  "archive-outline": "archivebox",
  "arrow-undo-outline": "arrow.uturn.backward",
  "camera-outline": "camera",
  "checkmark-circle-outline": "checkmark.circle",
  "checkmark-done-outline": "checkmark",
  "desktop-outline": "desktopcomputer",
  "folder-open-outline": "folder",
  "grid-outline": "square.grid.2x2",
  "images-outline": "photo.on.rectangle",
  "lock-closed-outline": "lock",
  "mail-unread-outline": "envelope.badge",
  "open-outline": "arrow.up.forward.square",
  "options-outline": "slider.horizontal.3",
  "pause-circle-outline": "pause.circle",
  "pencil-outline": "pencil",
  "power-outline": "power",
  "pulse-outline": "waveform.path.ecg",
  "refresh": "arrow.clockwise",
  "settings-outline": "gearshape",
  "speedometer-outline": "gauge.with.dots.needle.67percent",
  "trash-outline": "trash"
} as const satisfies Partial<Record<IconName, SFSymbol>>;
