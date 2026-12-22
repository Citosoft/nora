import type { NoraMarkCell } from "@/types/bot.types";

/** The cells of the app's icon (`renderer/icon.svg`): a pixel ring, two eyes and the dim stroke between them. */
const rows = [" ##### ", "#     #", "# # # #", "# # # #", "#     #", " ##### "];

/** The icon's grid step and cell size, scaled to sit inside a 100-unit disc. */
const step = 9;
const cell = 7.2;
const left = 50 - (6 * step + cell) / 2;
const top = 50 - (5 * step + cell) / 2;

export const noraMark: readonly NoraMarkCell[] = [
  ...rows.flatMap((row, y) => [...row].flatMap((mark, x) => mark === "#" ? [{ x: left + x * step, y: top + y * step, width: cell, height: cell, opacity: 1 }] : [])),
  { x: left + 3.03 * step, y: top + 2 * step, width: cell * 0.44, height: cell, opacity: 0.5 },
  { x: left + 3.43 * step, y: top + 3 * step, width: cell * 0.44, height: cell, opacity: 0.5 }
];
