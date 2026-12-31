import type { Root, RootContent } from "hast";
import type { Raw } from "mdast-util-to-hast";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { PluggableList } from "unified";

const TAG = /<(\/?)([a-z][\w.:-]*)[^>]*>/gi;
const VOID_TAGS = new Set(["br", "hr", "img", "source"]);
const RENDERED_TAGS = new Set((defaultSchema.tagNames ?? []).filter((name) => name !== "input"));

function rawNodes(node: Root | RootContent): Raw[] {
  if (node.type === "raw") return [node];
  return "children" in node ? node.children.flatMap(rawNodes) : [];
}

function tagsIn(value: string): { name: string; closing: boolean }[] {
  // Names keep their case: `<Table>` in prose is a component, not markup.
  return [...value.matchAll(TAG)].map((match) => ({ closing: match[1] === "/", name: match[2] }));
}

/**
 * Agents often name a tag without quoting it ("wrap it in <Provider>"). Parsing that as HTML would silently drop the
 * words, so only known tags that are properly closed stay as HTML; the rest is shown as it was written.
 */
function keepUnrenderedTagsAsText() {
  return (tree: Root): void => {
    const nodes = rawNodes(tree);
    const open = new Map<string, number>();
    for (const { name, closing } of nodes.flatMap((node) => tagsIn(node.value))) open.set(name, (open.get(name) ?? 0) + (closing ? -1 : 1));
    const rendered = (name: string): boolean => RENDERED_TAGS.has(name) && (VOID_TAGS.has(name) || open.get(name) === 0);
    for (const node of nodes) {
      const tags = tagsIn(node.value);
      if (!tags.length || !tags.every(({ name }) => rendered(name))) Object.assign(node, { type: "text" });
    }
  };
}

const { href: _href, ...protocols } = defaultSchema.protocols ?? {};

/** Safe HTML inside an agent's reply. Link addresses are left to MarkdownRenderer, which also allows file and task links. */
export const messageHtmlPlugins: PluggableList = [
  keepUnrenderedTagsAsText,
  rehypeRaw,
  [rehypeSanitize, { ...defaultSchema, protocols: { ...protocols, srcSet: ["http", "https"] } }]
];
