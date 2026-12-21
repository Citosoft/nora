import { SHARED_THREAD_DISCUSSION_HEADER, stripSharedThreadDiscussionPrompt } from "@shared/org-server/threads";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { SharedThreadMessage, SharedThreadMessageInput } from "@shared/types/org-server/threads.types";
import type { LocalSharedThreadBotInfo } from "@/components/app/types/sharedThreads.types";

const MAX_SYNCED_BODY = 31_500;

/** Display name used for `@mention` insertion and matching for an org member. */
export function memberMentionLabel(member: OrgMember): string {
  const name = member.name?.trim();
  if (name) return name;
  const email = member.email?.trim();
  if (email) return email.split("@")[0] || email;
  return member.userId;
}

/**
 * Finds org members referenced as `@<Name>` in `text`. Matches longest labels first so a full name
 * takes precedence over a shorter prefix, and checks token boundaries so emails are not matched.
 */
export function extractMentionedOrgMembers(text: string, members: readonly OrgMember[]): OrgMember[] {
  if (!text.includes("@") || !members.length) return [];
  let remaining = text.toLocaleLowerCase();
  const candidates = members
    .map((member) => ({ member, label: memberMentionLabel(member).toLocaleLowerCase() }))
    .filter((entry) => entry.label.length > 0)
    .sort((a, b) => b.label.length - a.label.length);

  const matched = new Map<string, OrgMember>();
  for (const { member, label } of candidates) {
    const token = `@${label}`;
    let index = remaining.indexOf(token);
    while (index !== -1) {
      const before = index > 0 ? remaining[index - 1] : " ";
      const after = remaining[index + token.length] ?? " ";
      const validBefore = /[\s([{,;:]/.test(before);
      const validAfter = /[\s)\]},.!?;:]/.test(after);
      if (validBefore && validAfter) {
        matched.set(member.userId, member);
        // Mask the matched span so a shorter prefix name does not double-match the same mention.
        remaining = `${remaining.slice(0, index)}${" ".repeat(token.length)}${remaining.slice(index + token.length)}`;
        index = remaining.indexOf(token, index + token.length);
      } else {
        index = remaining.indexOf(token, index + 1);
      }
    }
  }
  return [...matched.values()];
}

/** Converts completed local timeline message items into idempotent shared-thread message inputs. */
export function extractLocalTranscriptMessages(
  items: readonly TimelineItem[],
  bot: LocalSharedThreadBotInfo | null,
  ownerName: string
): SharedThreadMessageInput[] {
  const results: SharedThreadMessageInput[] = [];
  for (const item of items) {
    if (item.kind !== "message" || !item.complete) continue;
    const rawBody = (item.chatText ?? item.text).trim();
    if (!rawBody) continue;
    const body = rawBody.length > MAX_SYNCED_BODY ? `${rawBody.slice(0, MAX_SYNCED_BODY - 1)}…` : rawBody;
    const clientMsgId = sanitizeClientMsgId(`local:${item.id}`);
    if (item.role === "assistant") {
      results.push({
        clientMsgId,
        authorKind: "assistant",
        authorName: bot?.name ?? "Nora",
        botAvatar: bot?.avatar ?? null,
        body,
        mentions: []
      });
    } else if (item.role === "user") {
      const mirrored = stripSharedThreadDiscussionPrompt(body);
      if (!mirrored) continue;
      results.push({
        clientMsgId,
        authorKind: "user",
        authorName: ownerName.trim() || "Owner",
        body: mirrored,
        mentions: []
      });
    }
  }
  return results;
}

/** Human discussion messages synced after the last turn fed to the model (excluding local mirrored prompts). */
export function unfedDiscussionMessages(
  messages: readonly SharedThreadMessage[],
  lastModelFedSeq: number
): SharedThreadMessage[] {
  return messages.filter(
    (msg) => msg.seq > lastModelFedSeq && msg.authorKind === "user" && !msg.clientMsgId.startsWith("local:")
  );
}

/** Formats un-fed human discussion replies into an attributed prompt block for the next model turn. */
export function buildContinueWithNoraPrompt(
  unfed: readonly SharedThreadMessage[],
  ownerFollowUp?: string
): string {
  const lines = unfed.map((msg) => `${msg.authorName}: ${msg.body}`);
  const header = SHARED_THREAD_DISCUSSION_HEADER;
  const discussion = lines.length > 0 ? `${header}\n${lines.join("\n")}` : "";
  const followUp = ownerFollowUp?.trim() ?? "";
  if (discussion && followUp) return `${discussion}\n\n${followUp}`;
  return discussion || followUp;
}

function sanitizeClientMsgId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._:-]/g, "_").slice(0, 128);
  return cleaned.length >= 4 ? cleaned : `msg_${cleaned.padEnd(4, "0")}`;
}
