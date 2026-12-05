import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { COLOR_THEME_IDS, DEFAULT_COLOR_THEME_ID, isColorThemeId } from "@shared/appearance/colorThemes";
import { appearanceSchema } from "@shared/settings-sync/contracts";

test("recognizes only known theme ids", () => {
  assert.equal(isColorThemeId("ocean"), true);
  assert.equal(isColorThemeId(DEFAULT_COLOR_THEME_ID), true);
  for (const value of ["", "Ocean", "midnight", null, 3]) assert.equal(isColorThemeId(value), false);
});

test("every theme has a light and dark palette outside Tailwind layers", () => {
  const css = readFileSync(join(process.cwd(), "renderer/styles.css"), "utf8");
  const firstLayer = css.indexOf("@layer ");
  for (const id of COLOR_THEME_IDS) {
    for (const mode of ["light", "dark"]) {
      const at = css.indexOf(`[data-color-theme="${id}"][data-theme="${mode}"]`);
      assert.ok(at >= 0, `${id} ${mode} palette is missing`);
      // Tailwind drops layered rules it cannot match against content files, which removed these selectors.
      assert.ok(at < firstLayer, `${id} ${mode} palette must sit before any @layer block`);
    }
  }
  // Each palette names the swatch color its orb shows and the accent it uses while the accent setting is Theme.
  assert.equal(css.match(/--theme-swatch:/g)?.length, COLOR_THEME_IDS.length * 2);
  assert.equal(css.match(/--theme-accent:/g)?.length, COLOR_THEME_IDS.length * 2);
});

test("the synced appearance accepts every theme and rejects unknown ones", () => {
  const theme = appearanceSchema.shape.colorTheme;
  for (const id of COLOR_THEME_IDS) assert.equal(theme.safeParse(id).success, true);
  assert.equal(theme.safeParse("midnight").success, false);
});

function grayLuminance(lightnessPct: number): number {
  const srgb = lightnessPct / 100;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function wcagContrastRatio(aLightnessPct: number, bLightnessPct: number): number {
  const a = grayLuminance(aLightnessPct);
  const b = grayLuminance(bLightnessPct);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("default Nora dark palette stays near black while preserving panel contrast ratios", () => {
  const css = readFileSync(join(process.cwd(), "renderer/styles.css"), "utf8");
  const match = css.match(/\[data-color-theme="nora"\]\[data-theme="dark"\]\s*\{([^}]+)\}/);
  assert.ok(match, "nora dark palette block is missing");
  const readLightness = (token: string): number => {
    const tokenMatch = match[1].match(new RegExp(`${token}:\\s*\\d+(?:\\.\\d+)?\\s+\\d+(?:\\.\\d+)?%\\s+(\\d+(?:\\.\\d+)?)%`));
    assert.ok(tokenMatch, `missing ${token} in nora dark palette`);
    return Number(tokenMatch[1]);
  };

  const chrome = readLightness("--chrome-background");
  const background = readLightness("--background");
  const shell = readLightness("--shell-background");
  const card = readLightness("--card");
  const muted = readLightness("--muted");
  const border = readLightness("--border");

  assert.ok(chrome < background && background < shell && shell < card && card < muted && muted < border);
  assert.ok(background <= 4, `expected near-black background lightness <= 4%, got ${background}%`);

  // Original Nora dark panel surface contrast ratios (9.5 / 10 / 11.5 / 14 / 15%) must stay within 1%.
  const checks: Array<[string, number, number, number]> = [
    ["chrome->background", chrome, background, wcagContrastRatio(9.5, 10)],
    ["background->shell", background, shell, wcagContrastRatio(10, 11.5)],
    ["chrome->shell", chrome, shell, wcagContrastRatio(9.5, 11.5)],
    ["background->card", background, card, wcagContrastRatio(10, 14)],
    ["shell->card", shell, card, wcagContrastRatio(11.5, 14)],
    ["card->muted", card, muted, wcagContrastRatio(14, 15)]
  ];
  for (const [label, a, b, expected] of checks) {
    const actual = wcagContrastRatio(a, b);
    assert.ok(Math.abs(actual / expected - 1) < 0.01, `${label} contrast ratio drifted: expected ${expected.toFixed(4)}, got ${actual.toFixed(4)}`);
  }
  assert.ok(border > muted && border <= 16, `expected muted dark panel border in (${muted}%, 16%], got ${border}%`);
});
