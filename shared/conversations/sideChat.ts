import type { SideChatCommandMatch, SideChatExcerpt } from "@shared/types/conversation/sideChat.types";

const SIDE_CHAT_PREFIX = /^\/(?:btw|side)(?:$|\s+([\s\S]*))$/i;
const MAX_CONTEXT_CHARS = 3_000;
const MAX_EXCERPT_CHARS = 600;
const MAX_EXCERPTS = 6;

/** Recognizes `/btw` or `/side` (with optional inline prompt) at the start of a composer message. */
export function parseSideChatCommand(text: string): SideChatCommandMatch {
  const trimmed = text.trim();
  const match = SIDE_CHAT_PREFIX.exec(trimmed);
  if (!match) return { matched: false };
  return { matched: true, prompt: (match[1] ?? "").trim() };
}

/** Builds the first prompt for an ephemeral side chat, carrying a bounded read-only snapshot of the parent thread. */
export function buildSideChatContextPrompt(
  prompt: string,
  parentTitle: string | null,
  recentMessages: readonly SideChatExcerpt[]
): string {
  const question = prompt.trim();
  const excerpts = recentMessages
    .filter((entry) => entry.text.trim().length > 0)
    .slice(-MAX_EXCERPTS)
    .map((entry) => {
      const cleaned = entry.text.trim();
      const clipped = cleaned.length > MAX_EXCERPT_CHARS ? `${cleaned.slice(0, MAX_EXCERPT_CHARS)}…` : cleaned;
      return `${entry.role === "user" ? "User" : "Assistant"}: ${clipped}`;
    });

  if (!excerpts.length && !parentTitle) return question;

  const headerLines = [
    "Ephemeral side-chat question (read-only tangent; do not modify files unless explicitly asked).",
    ...(parentTitle ? [`Main thread title: ${parentTitle}`] : [])
  ];
  let budget = MAX_CONTEXT_CHARS - headerLines.join("\n").length;
  const included: string[] = [];
  for (let index = excerpts.length - 1; index >= 0; index--) {
    const line = excerpts[index];
    if (!line) continue;
    if (line.length + 2 > budget) break;
    included.unshift(line);
    budget -= line.length + 2;
  }
  const contextBlock = included.length
    ? `${headerLines.join("\n")}\n\nRecent main thread context:\n${included.join("\n\n")}`
    : headerLines.join("\n");
  return `${contextBlock}\n\nSide question:\n${question}`;
}
