import { buildAppMonacoThemeData, hslTripletToHex } from "@/components/app/logic/appMonacoTheme";
import assert from "node:assert/strict";
import test from "node:test";

test("hslTripletToHex converts app palette triplets, with optional alpha", () => {
  assert.equal(hslTripletToHex("0 0% 100%"), "#ffffff");
  assert.equal(hslTripletToHex("0 0% 14%"), "#242424");
  assert.equal(hslTripletToHex("0 100% 50%"), "#ff0000");
  assert.equal(hslTripletToHex(" 120 100% 25% "), "#008000");
  assert.equal(hslTripletToHex("240 100% 50%", 0.5), "#0000ff80");
  assert.equal(hslTripletToHex(""), null);
  assert.equal(hslTripletToHex("var(--theme-accent)"), null);
});

test("buildAppMonacoThemeData maps the palette onto editor chrome and keeps the base syntax colours", () => {
  const palette: Record<string, string> = { "--card": "0 0% 14%", "--foreground": "0 0% 100%", "--primary": "0 100% 50%" };
  const theme = buildAppMonacoThemeData((name) => palette[name] ?? "", "vs-dark");
  assert.equal(theme.base, "vs-dark");
  assert.equal(theme.inherit, true);
  assert.equal(theme.colors["editor.background"], "#242424");
  assert.equal(theme.colors["editor.foreground"], "#ffffff");
  assert.equal(theme.colors["editorCursor.foreground"], "#ff0000");
  assert.equal(theme.colors["editor.selectionBackground"], "#ff00004d");
  // Variables the palette does not provide fall back to the base theme rather than an invalid colour.
  assert.equal("editorWidget.background" in theme.colors, false);
});
