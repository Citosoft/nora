// Renders the mobile app's icons, splash art and film grain from the shared mark geometry used by the desktop app.
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { NORA_GLASS_INK, noraFilledGlyphSvg, noraGlassIconSvg, noraGlassSvg, noraGlyphSvg, noraTabIconSvg } from "../../../scripts/noraMark.mjs";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** iOS and maskable web icons must be opaque, full-bleed squares; the platform applies its own mask. */
const fullBleedIcon = noraGlassIconSvg();
/** Android shows only the middle two thirds of an adaptive icon. */
const adaptiveIcon = noraGlassIconSvg({ headScale: 0.46 });

const opaqueIcons = [
  { file: "assets/icon-ios.png", svg: fullBleedIcon, size: 1024 },
  { file: "assets/icon-android.png", svg: adaptiveIcon, size: 1024 },
  { file: "assets/favicon.png", svg: noraTabIconSvg(), size: 48 },
  { file: "public/icons/apple-touch-icon.png", svg: fullBleedIcon, size: 180 },
  { file: "public/icons/icon-192.png", svg: fullBleedIcon, size: 192 },
  { file: "public/icons/icon-512.png", svg: fullBleedIcon, size: 512 }
];

for (const { file, svg, size } of opaqueIcons) {
  await sharp(Buffer.from(svg)).resize(size, size).flatten().removeAlpha().png().toFile(path.join(appDir, file));
}
// Splash art is the glass mark on transparency, lit for each splash screen like the mark `AuthLoading` replaces it with.
const splashIcons = [
  { file: "assets/splash-icon.png", scheme: "light", color: NORA_GLASS_INK.light },
  { file: "assets/splash-icon-dark.png", scheme: "dark", color: NORA_GLASS_INK.dark }
];
for (const { file, ...mark } of splashIcons) {
  await sharp(Buffer.from(noraGlassSvg(mark))).resize(512, 512).png().toFile(path.join(appDir, file));
}

// The system tab bar tints these itself and shows them at 24 points, with the same margin as the other tabs' icons.
const tabGlyph = { color: "#000000", padding: 7 };
for (const [name, svg] of [["nora-tab", noraGlyphSvg(tabGlyph)], ["nora-tab-selected", noraFilledGlyphSvg(tabGlyph)]]) {
  for (const scale of [1, 2, 3]) {
    await sharp(Buffer.from(svg)).resize(24 * scale, 24 * scale).png().toFile(path.join(appDir, `assets/${name}${scale === 1 ? "" : `@${scale}x`}.png`));
  }
}

/** Film grain for `SunriseField`: a tile of light and dark specks. One size only, as the web build cannot load an image that lacks a 1x file. Seeded, so running this again changes nothing. */
const grainSize = 256;
const grainStrength = 46;
let seed = 7;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
};
const grain = Buffer.alloc(grainSize * grainSize * 2);
for (let index = 0; index < grain.length; index += 2) {
  const speck = random() + random() - 1;
  grain[index] = speck > 0 ? 255 : 0;
  grain[index + 1] = Math.round(Math.abs(speck) * 2 * grainStrength);
}
await sharp(grain, { raw: { width: grainSize, height: grainSize, channels: 2 } }).png({ compressionLevel: 9 }).toFile(path.join(appDir, "assets/grain.png"));
