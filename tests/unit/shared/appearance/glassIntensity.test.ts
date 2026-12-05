import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeGlassSurfaceTokens,
  DEFAULT_GLASS_INTENSITY,
  describeGlassIntensity,
  normalizeGlassIntensity
} from "@shared/appearance/glassIntensity";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import { withMainOwnedSettings } from "@main/helpers/mainOwnedSettings";
import { applySettings, captureSettings } from "@main/settings-sync/preferences";
import { syncAppearance } from "../../helpers/settingsSync";

test("normalizeGlassIntensity clamps, rounds, and defaults invalid values to 0", () => {
  assert.equal(DEFAULT_GLASS_INTENSITY, 0);
  assert.equal(normalizeGlassIntensity(undefined), 0);
  assert.equal(normalizeGlassIntensity("50"), 0);
  assert.equal(normalizeGlassIntensity(Number.NaN), 0);
  assert.equal(normalizeGlassIntensity(Number.POSITIVE_INFINITY), 0);
  assert.equal(normalizeGlassIntensity(-15), 0);
  assert.equal(normalizeGlassIntensity(140), 100);
  assert.equal(normalizeGlassIntensity(42.6), 43);
});

test("describeGlassIntensity maps the full 0..100 range to readable levels", () => {
  assert.equal(describeGlassIntensity(0), "Off");
  assert.equal(describeGlassIntensity(15), "Subtle");
  assert.equal(describeGlassIntensity(45), "Frosted");
  assert.equal(describeGlassIntensity(65), "Translucent");
  assert.equal(describeGlassIntensity(90), "Crystal");
});

test("computeGlassSurfaceTokens returns opaque disabled tokens at 0 and scales smoothly across 1..100", () => {
  const offDark = computeGlassSurfaceTokens(0, "dark");
  assert.equal(offDark.enabled, false);
  assert.equal(offDark.chromeAlpha, 1);
  assert.equal(offDark.shellAlpha, 1);
  assert.equal(offDark.canvasAlpha, 1);
  assert.equal(offDark.blurPx, 0);

  const subtleDark = computeGlassSurfaceTokens(25, "dark");
  const crystalDark = computeGlassSurfaceTokens(100, "dark");
  assert.equal(subtleDark.enabled, true);
  assert.equal(crystalDark.enabled, true);
  assert.ok(crystalDark.chromeAlpha < subtleDark.chromeAlpha);
  assert.ok(crystalDark.shellAlpha < subtleDark.shellAlpha);
  assert.ok(crystalDark.canvasAlpha < subtleDark.canvasAlpha);
  assert.ok(crystalDark.blurPx > subtleDark.blurPx);
  // Chrome stays more translucent than sidebars, and sidebars more translucent than the reading canvas.
  assert.ok(crystalDark.chromeAlpha < crystalDark.shellAlpha);
  assert.ok(crystalDark.shellAlpha < crystalDark.canvasAlpha);

  // Light mode stays slightly more frosted than dark mode for legibility, with subtle translucent hairlines.
  const subtleLight = computeGlassSurfaceTokens(25, "light");
  const crystalLight = computeGlassSurfaceTokens(100, "light");
  assert.ok(crystalLight.canvasAlpha > crystalDark.canvasAlpha);
  assert.ok(crystalLight.highlightAlpha > crystalDark.highlightAlpha);
  assert.ok(crystalLight.dividerAlpha > subtleLight.dividerAlpha);
  assert.ok(crystalDark.dividerAlpha > subtleDark.dividerAlpha);
});

test("glassIntensity persists through main-owned settings clamping and syncs across devices", () => {
  const baseline = structuredClone(DEFAULT_APP_SETTINGS);
  const clamped = withMainOwnedSettings(baseline, { ...baseline, glassIntensity: 180 }, baseline);
  assert.equal(clamped.glassIntensity, 100);

  const expected = captureSettings(baseline, syncAppearance);
  assert.equal(expected.glassIntensity, 0);
  const synced = applySettings(baseline, syncAppearance, { glassIntensity: 55 }, expected, []);
  assert.equal(synced.glassIntensity, 55);
});
