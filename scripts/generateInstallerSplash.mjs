/**
 * Draws the animation Windows shows while Nora installs (`renderer/installer-loading.gif`): the mark over a
 * grainy sunrise, glancing and blinking above a moving bar. Run it by hand and commit the result; the build
 * does not, because the text is drawn with fonts the build machine may not have.
 */
import path from "node:path";
import sharp from "sharp";
import { NORA_MARK } from "../shared/brand/noraMark.ts";
import { noraMarkArt } from "./noraMark.mjs";

const WIDTH = 480;
const HEIGHT = 320;
const FRAMES = 64;
const FRAME_MS = 60;
const MARK = { size: 92, x: 194, y: 84 };
const BAR = { width: 132, height: 4, x: 174, y: 252, glow: 48 };
const outputPath = path.resolve("renderer", "installer-loading.gif");
const fontPath = path.resolve("renderer", "fonts", "Geist-Variable.woff2");

/** The sunrise from the horizon up, by distance above the bottom edge. */
const SKY = [[0, [255, 172, 96]], [0.13, [240, 98, 136]], [0.3, [110, 58, 222]], [0.52, [34, 18, 92]], [0.8, [7, 6, 13]], [1, [7, 6, 13]]];

const smooth = (t) => t * t * (3 - 2 * t);

function skyColor(at) {
  const next = SKY.findIndex(([stop]) => stop >= at);
  if (next <= 0) return SKY[0][1];
  const [[from, a], [to, b]] = [SKY[next - 1], SKY[next]];
  const t = smooth((at - from) / (to - from));
  return a.map((channel, index) => channel + (b[index] - channel) * t);
}

/** Repeatable noise, so running the script again gives the same picture. */
function noise(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** The still background. The grain also hides the bands a 256-colour GIF would otherwise show. */
function background() {
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const bend = ((x - WIDTH / 2) / WIDTH) ** 2 * 0.55;
      const height = Math.min(1, Math.max(0, (HEIGHT - 1 - y) / HEIGHT + bend + (noise(x, y) - 0.5) * 0.13));
      skyColor(height).forEach((channel, index) => { pixels[(y * WIDTH + x) * 3 + index] = Math.round(channel); });
    }
  }
  return sharp(pixels, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }).png().toBuffer();
}

/** Eases between keyframes given as [frame, value]; the last one leads back to the first. */
function track(keys, frame) {
  const next = keys.findIndex(([at]) => at > frame);
  if (next < 1) return keys[next === 0 ? 0 : keys.length - 1][1];
  const [[from, a], [to, b]] = [keys[next - 1], keys[next]];
  return a + (b - a) * smooth((frame - from) / (to - from));
}

const glanceKeys = [[0, 0], [8, 0], [12, 7], [22, 7], [26, 0], [36, 0], [40, -7], [50, -7], [54, 0]];
const blinkKeys = [[0, 1], [29, 1], [31, 0.18], [33, 1], [57, 1], [59, 0.18], [61, 1]];

function overlay(frame) {
  const middle = NORA_MARK.size / 2;
  const eyeLine = 48.5;
  const faceTransform = `translate(${middle + track(glanceKeys, frame)} ${eyeLine}) scale(1 ${track(blinkKeys, frame)}) translate(${-middle} ${-eyeLine})`;
  const glowX = BAR.x - BAR.glow + ((frame * 2) % FRAMES) / FRAMES * (BAR.width + BAR.glow);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">` +
    `<clipPath id="bar"><rect x="${BAR.x}" y="${BAR.y}" width="${BAR.width}" height="${BAR.height}" rx="${BAR.height / 2}"/></clipPath>` +
    `<g clip-path="url(#bar)"><rect x="${BAR.x}" y="${BAR.y}" width="${BAR.width}" height="${BAR.height}" fill="#fff" fill-opacity=".25"/>` +
    `<rect x="${glowX}" y="${BAR.y}" width="${BAR.glow}" height="${BAR.height}" rx="${BAR.height / 2}" fill="#fff"/></g>` +
    `<g transform="translate(${MARK.x} ${MARK.y}) scale(${MARK.size / NORA_MARK.size})">${noraMarkArt({ faceTransform })}</g></svg>`);
}

const label = await sharp({ text: { text: '<span foreground="white">Installing Nora</span>', font: "Geist Medium 15", fontfile: fontPath, rgba: true, dpi: 96 } }).png().toBuffer({ resolveWithObject: true });
const scene = await sharp(await background())
  .composite([{ input: label.data, left: Math.round((WIDTH - label.info.width) / 2), top: 208 }]).png().toBuffer();
const frames = await Promise.all(Array.from({ length: FRAMES }, (_, frame) => sharp(scene).composite([{ input: overlay(frame) }]).removeAlpha().png().toBuffer()));

await sharp(frames, { join: { animated: true } })
  .gif({ delay: Array(FRAMES).fill(FRAME_MS), loop: 0, colours: 256, dither: 0, interFrameMaxError: 6, effort: 10 })
  .toFile(outputPath);
