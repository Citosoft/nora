/** Nora's mark as standalone SVG files, drawn from the geometry the apps share. */
import { NORA_GLASS, NORA_GLYPH, NORA_MARK, NORA_MARK_COLORS, NORA_MONO_COLORS } from "../shared/brand/noraMark.ts";

const { size: SIZE, head, eyes, bridge } = NORA_MARK;

/** The stronger bridge that small renders need for the N to survive. */
export const SMALL_BRIDGE_OPACITY = 0.72;

function face(color, bridgeOpacity) {
  return `<g fill="none" stroke="${color}" stroke-linecap="round">` +
    `<path d="${bridge.path}" stroke-width="${bridge.width}" stroke-opacity="${bridgeOpacity}"/>` +
    `<path d="${eyes.path}" stroke-width="${eyes.width}"/></g>`;
}

/** The face inside its outlined head, in a single colour. */
function outlinedHead(color, bridgeOpacity) {
  return `<path d="${head}" transform="${NORA_GLYPH.outlineTransform}" fill="none" stroke="${color}" stroke-width="${NORA_GLYPH.outlineWidth}"/>` +
    face(color, bridgeOpacity);
}

/** The face, in `color`, in a clear glass head lit for a `light` or `dark` background. */
function glassHead(color, scheme) {
  const { sky, thickness, rim, edgeWidth, glint, bounce, highlight, [scheme]: strength } = NORA_GLASS;
  const stops = (list, tint = "#FFFFFF") => list.map(([offset, opacity]) => `<stop offset="${offset}" stop-color="${tint}" stop-opacity="${opacity}"/>`).join("");
  const sheen = (id, { x1, y1, x2, y2, stops: list }) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
  const glow = (id, { at, r }) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${at}" cy="${at}" r="${r}">${stops(highlight.stops)}</radialGradient>`;
  return `<defs><clipPath id="glass"><path d="${head}"/></clipPath>${sheen("sky", sky)}${sheen("rim", rim)}` +
    `<radialGradient id="thickness" r="${thickness.r}">${stops(thickness.stops, color)}</radialGradient>${glow("glint", glint)}${glow("bounce", bounce)}</defs>` +
    `<path d="${head}" fill="url(#sky)" fill-opacity="${strength.sky}"/><path d="${head}" fill="url(#thickness)"/>` +
    `<g clip-path="url(#glass)" fill="none" stroke-width="${edgeWidth}"><path d="${head}" stroke="${color}" stroke-opacity="${strength.line}"/>` +
    `<path d="${head}" stroke="url(#rim)" stroke-opacity="${strength.rim}"/></g>` +
    `<g fill="none" stroke-width="${highlight.width}" stroke-linecap="round"><path d="${glint.path}" stroke="url(#glint)"/>` +
    `<path d="${bounce.path}" stroke="url(#bounce)" stroke-opacity="${strength.bounce}"/></g>` +
    face(color, bridge.opacity);
}

/** The tileless glyph in a single colour, for menu bars and in-app branding; `padding` is in glyph units. */
export function noraGlyphSvg({ color, bridgeOpacity = bridge.opacity, padding = 0 }) {
  const box = SIZE + padding * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box * 10}" height="${box * 10}" viewBox="${-padding} ${-padding} ${box} ${box}">` +
    `${outlinedHead(color, bridgeOpacity)}</svg>\n`;
}

/** The head filled in with the face cut out of it: the glyph's selected state in a tab bar. */
export function noraFilledGlyphSvg({ color, padding = 0 }) {
  const box = SIZE + padding * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box * 10}" height="${box * 10}" viewBox="${-padding} ${-padding} ${box} ${box}">` +
    `<mask id="face" maskUnits="userSpaceOnUse" x="0" y="0" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" fill="#FFFFFF"/>${face("#000000", bridge.opacity)}</mask>` +
    `<path d="${head}" fill="${color}" mask="url(#face)"/></svg>\n`;
}

/** The face's colour in the glass mark on a light and a dark background. */
export const NORA_GLASS_INK = { light: "#0D0D0D", dark: "#FFFFFF" };

/** The glass mark on its own, for a `light` or `dark` background. */
export function noraGlassSvg({ color, scheme }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 ${SIZE} ${SIZE}">${glassHead(color, scheme)}</svg>\n`;
}

/** The contents of the full-colour mark, for composing into other artwork; `faceTransform` moves the eyes. */
export function noraMarkArt({ bridgeOpacity = bridge.opacity, faceTransform = "" } = {}) {
  const { gradient, shine } = NORA_MARK_COLORS;
  const shape = (fill) => `<path d="${head}" fill="${fill}"/>`;
  return `<defs><linearGradient id="head" gradientUnits="userSpaceOnUse" x1="${gradient.x1}" y1="${gradient.y1}" x2="${gradient.x2}" y2="${gradient.y2}">` +
    gradient.stops.map(({ offset, color }) => `<stop offset="${offset}" stop-color="${color}"/>`).join("") +
    `</linearGradient><radialGradient id="shine" gradientUnits="userSpaceOnUse" cx="${shine.cx}" cy="${shine.cy}" r="${shine.r}">` +
    `<stop offset="0" stop-color="${shine.color}" stop-opacity="${shine.opacity}"/><stop offset="1" stop-color="${shine.color}" stop-opacity="0"/>` +
    `</radialGradient></defs>${shape("url(#head)")}${shape("url(#shine)")}` +
    (faceTransform ? `<g transform="${faceTransform}">${face(NORA_MARK_COLORS.face, bridgeOpacity)}</g>` : face(NORA_MARK_COLORS.face, bridgeOpacity));
}

/** The full-colour app icon. */
export function noraMarkSvg(options) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 ${SIZE} ${SIZE}">${noraMarkArt(options)}</svg>\n`;
}

/** How much of the tile the head spans. */
const TILE_HEAD_SCALE = 0.68;

/** The black tile's gradient, softly lit from above. */
const tileGradient = `<linearGradient id="tile" x2="0" y2="1"><stop offset="0" stop-color="${NORA_MONO_COLORS.top}"/><stop offset="1" stop-color="${NORA_MONO_COLORS.bottom}"/></linearGradient>`;

/** The white head for a black tile, `headSize` wide in the middle of a `canvas`. `small` swaps the glass, whose highlights blur away, for the plain outline. */
function tileHead({ canvas, headSize, small }) {
  const offset = (canvas - headSize) / 2;
  return `<g transform="translate(${offset} ${offset}) scale(${headSize / SIZE})">` +
    `${small ? outlinedHead(NORA_MONO_COLORS.face, SMALL_BRIDGE_OPACITY) : glassHead(NORA_MONO_COLORS.face, "dark")}</g>`;
}

/** The glass head on a black square that fills the canvas, for phones and browsers, which crop icons themselves. */
export function noraGlassIconSvg({ small = false, headScale = TILE_HEAD_SCALE } = {}) {
  const canvas = 1024;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}"><defs>${tileGradient}</defs>` +
    `<rect width="${canvas}" height="${canvas}" fill="url(#tile)"/>${tileHead({ canvas, headSize: canvas * headScale, small })}</svg>\n`;
}

/** The icon for browser tabs, which shrink it to 16px, so the outline fills more of the tile. */
export function noraTabIconSvg() {
  return noraGlassIconSvg({ small: true, headScale: 0.84 });
}

/** Apple's icon grid: a rounded square with a margin for its shadow. macOS shrinks icons of any other shape onto a grey tile. */
const MAC_TILE = { canvas: 1024, inset: 100, size: 824, radius: 185 };

/**
 * The macOS app icon: a glass head on a black tile, softly lit from above with a fine edge so it holds up on a dark Dock.
 * `small` swaps the glass, whose highlights blur away at menu and list sizes, for the plain outline.
 */
export function noraMacIconSvg({ small = false } = {}) {
  const { canvas, inset, size, radius } = MAC_TILE;
  const { edge } = NORA_MONO_COLORS;
  const tile = (at, attributes) => `<rect x="${inset + at}" y="${inset + at}" width="${size - at * 2}" height="${size - at * 2}" rx="${radius - at}" ${attributes}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}"><defs>` +
    `${tileGradient}<linearGradient id="edge" x2="0" y2="1"><stop offset="0" stop-color="${edge}" stop-opacity=".34"/><stop offset="1" stop-color="${edge}" stop-opacity=".1"/></linearGradient>` +
    `<filter id="shadow" x="-10%" y="-10%" width="120%" height="125%"><feGaussianBlur stdDeviation="12"/></filter></defs>` +
    `<g transform="translate(0 12)">${tile(0, 'fill="#000" fill-opacity=".3" filter="url(#shadow)"')}</g>` +
    `${tile(0, 'fill="url(#tile)"')}${tile(3, 'fill="none" stroke="url(#edge)" stroke-width="6"')}` +
    `${tileHead({ canvas, headSize: size * TILE_HEAD_SCALE, small })}</svg>\n`;
}
