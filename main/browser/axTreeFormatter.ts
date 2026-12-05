import type { CdpAxNode, FormattedAxTree } from "@main/types/browser/browserCdp.types";

const DEFAULT_MAX_NODES = 250;
const MAX_LABEL_CHARS = 120;

const INTERACTIVE_ROLES = new Set([
  "button",
  "link",
  "textbox",
  "searchbox",
  "combobox",
  "checkbox",
  "radio",
  "switch",
  "slider",
  "spinbutton",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "listbox",
  "treeitem"
]);

const STRUCTURAL_ROLES = new Set([
  "RootWebArea",
  "WebArea",
  "document",
  "main",
  "navigation",
  "banner",
  "contentinfo",
  "complementary",
  "region",
  "form",
  "dialog",
  "alertdialog",
  "alert",
  "status",
  "heading",
  "list",
  "listitem",
  "table",
  "row",
  "cell",
  "columnheader",
  "rowheader",
  "article",
  "section",
  "img",
  "StaticText"
]);

function readStringValue(value: { value?: string | number | boolean | null } | undefined): string {
  if (!value || value.value === undefined || value.value === null) return "";
  return String(value.value).replace(/\s+/g, " ").trim();
}

function truncateText(text: string, maxChars = MAX_LABEL_CHARS): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function readNodeFlags(node: CdpAxNode): string[] {
  const flags: string[] = [];
  for (const prop of node.properties ?? []) {
    const val = prop.value?.value;
    if (prop.name === "focused" && val === true) flags.push("focused");
    else if (prop.name === "disabled" && val === true) flags.push("disabled");
    else if (prop.name === "checked" && (val === true || val === "true" || val === "mixed")) flags.push(`checked=${String(val)}`);
    else if (prop.name === "selected" && val === true) flags.push("selected");
    else if (prop.name === "expanded" && typeof val === "boolean") flags.push(val ? "expanded" : "collapsed");
    else if (prop.name === "required" && val === true) flags.push("required");
    else if (prop.name === "level" && typeof val === "number") flags.push(`level=${val}`);
  }
  return flags;
}

/**
 * Formats a CDP `Accessibility.getFullAXTree` node list into a compact indented text tree, assigning `@e1`, `@e2`, ...
 * refs to interactive elements (mapped to `backendDOMNodeId`) so agents can click or fill them reliably.
 */
export function formatCdpAxTree(
  nodes: readonly CdpAxNode[],
  options: { maxNodes?: number; interactiveOnly?: boolean } = {}
): FormattedAxTree {
  const maxNodes = Math.max(10, Math.min(options.maxNodes ?? DEFAULT_MAX_NODES, 1000));
  const interactiveOnly = options.interactiveOnly === true;
  const byId = new Map<string, CdpAxNode>();
  const childSet = new Set<string>();

  for (const node of nodes) {
    byId.set(node.nodeId, node);
    for (const childId of node.childIds ?? []) {
      childSet.add(childId);
    }
  }

  const roots = nodes.filter((node) => !childSet.has(node.nodeId));
  const lines: string[] = [];
  const refs = new Map<string, number>();
  let refCounter = 0;
  let truncated = false;
  const visited = new Set<string>();

  function visit(nodeId: string, depth: number): void {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = byId.get(nodeId);
    if (!node) return;

    const role = readStringValue(node.role);
    const name = truncateText(readStringValue(node.name));
    const value = truncateText(readStringValue(node.value));
    const isInteractive = INTERACTIVE_ROLES.has(role);
    const isMeaningful = !node.ignored && (
      isInteractive ||
      (!interactiveOnly && STRUCTURAL_ROLES.has(role) && (name.length > 0 || value.length > 0 || role === "RootWebArea" || role === "dialog" || role === "main" || role === "navigation" || role === "form"))
    );

    let nextDepth = depth;
    if (isMeaningful) {
      if (lines.length >= maxNodes) {
        truncated = true;
        return;
      }
      let refTag = "";
      if (isInteractive && typeof node.backendDOMNodeId === "number") {
        refCounter += 1;
        const ref = `@e${refCounter}`;
        refs.set(ref, node.backendDOMNodeId);
        refTag = `[${ref}] `;
      }
      const flags = readNodeFlags(node);
      const parts: string[] = [`${"  ".repeat(Math.min(depth, 10))}${refTag}${role}`];
      if (name) parts.push(JSON.stringify(name));
      if (value && value !== name) parts.push(`value=${JSON.stringify(value)}`);
      if (flags.length > 0) parts.push(`(${flags.join(", ")})`);
      lines.push(parts.join(" "));
      nextDepth = depth + 1;
    }

    for (const childId of node.childIds ?? []) {
      if (truncated) return;
      visit(childId, nextDepth);
    }
  }

  for (const root of roots) {
    if (truncated) break;
    visit(root.nodeId, 0);
  }

  return {
    tree: lines.length > 0 ? lines.join("\n") : "(empty accessibility tree)",
    refs,
    elementCount: refCounter,
    truncated
  };
}
