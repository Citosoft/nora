import type { ComposerTag, ComposerTagMatch } from "@shared/types/conversation/composerTags.types";
import { providerKindSchema } from "@shared/providers/providerKinds";

const TAG = /\[@([^[\]\r\n]+)\]\((nora:\/\/(?:device|model)\/[^\s()<>]+)\)/g;

/** Also escapes the parentheses `encodeURIComponent` leaves, which would end the Markdown link early. */
const segment = (value: string): string => encodeURIComponent(value).replace(/[()]/g, (character) => character === "(" ? "%28" : "%29");

/** Tags are saved as Markdown links: `[@name](nora://device/<id>)` or `[@name](nora://model/<provider>/<instance>/<model>)`. */
export function formatComposerTag(tag: ComposerTag): string {
  const path = tag.kind === "device" ? ["device", tag.deviceId] : ["model", tag.providerKind, tag.instanceId, tag.modelId];
  const name = tag.name.replace(/[[\]\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return `[@${name}](nora://${path.map(segment).join("/")})`;
}

export function parseComposerTag(href: string | undefined, label: string): ComposerTag | null {
  const match = /^nora:\/\/(device|model)\/(.+)$/.exec(href ?? "");
  const name = label.startsWith("@") ? label.slice(1).trim() : "";
  if (!match || !name) return null;
  let parts: string[];
  try { parts = (match[2] ?? "").split("/").map(decodeURIComponent); } catch { return null; }
  const [first, instanceId, modelId, ...rest] = parts;
  if (!first || rest.length) return null;
  if (match[1] === "device") return instanceId === undefined ? { kind: "device", name, deviceId: first } : null;
  const provider = providerKindSchema.safeParse(first);
  return provider.success && instanceId && modelId ? { kind: "model", name, providerKind: provider.data, instanceId, modelId } : null;
}

export function isComposerTagLink(href: string): boolean { return parseComposerTag(href, "@tag") !== null; }

export function findComposerTags(text: string): ComposerTagMatch[] {
  return [...text.matchAll(TAG)].flatMap((match) => {
    const tag = parseComposerTag(match[2], `@${match[1]}`);
    return tag ? [{ index: match.index, source: match[0], tag }] : [];
  });
}

/** The text as it reads on screen, for titles, previews and other places that show no pills. */
export function plainComposerTags(text: string): string {
  return text.replace(TAG, (source, name: string, href: string) => parseComposerTag(href, `@${name}`) ? `@${name}` : source);
}
