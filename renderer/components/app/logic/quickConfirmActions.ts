import type { QuickConfirmAction } from "@/components/app/types/quickConfirm.types";

const MAX_PROMPT_LINE_CHARS = 120;
const OPEN_ENDED_START = /^(what|which|where|when|why|how|who|whose|whom)\b/i;
const CHOICE_OR_PATTERN = /\b\w+\s+or\s+\w+/i;
const YES_NO_OR_PATTERN = /\bor\s+(?:not|no|cancel|skip|hold\s+off|leave\s+it|keep\s+it)\s*\?$/i;

const ACTION_VERBS: ReadonlyArray<{
  pattern: RegExp;
  label: string;
  confirmReply: string;
  declineLabel: string;
  declineReply: string;
}> = [
  { pattern: /\bcommit\s+and\s+push\b/i, label: "Commit & push", confirmReply: "Yes, commit and push.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\bsend\b/i, label: "Send", confirmReply: "Yes, send it.", declineLabel: "Don't send", declineReply: "No, don't send it." },
  { pattern: /\bpost\b/i, label: "Post", confirmReply: "Yes, post it.", declineLabel: "Don't post", declineReply: "No, don't post it." },
  { pattern: /\bpublish\b/i, label: "Publish", confirmReply: "Yes, publish it.", declineLabel: "Cancel", declineReply: "No, don't publish it." },
  { pattern: /\breply\b/i, label: "Reply", confirmReply: "Yes, send the reply.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\bsubmit\b/i, label: "Submit", confirmReply: "Yes, submit it.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\bshare\b/i, label: "Share", confirmReply: "Yes, share it.", declineLabel: "Cancel", declineReply: "No, don't share it." },
  { pattern: /\bmerge\b/i, label: "Merge", confirmReply: "Yes, merge it.", declineLabel: "Cancel", declineReply: "No, don't merge it." },
  { pattern: /\bpush\b/i, label: "Push", confirmReply: "Yes, push it.", declineLabel: "Cancel", declineReply: "No, don't push." },
  { pattern: /\bcommit\b/i, label: "Commit", confirmReply: "Yes, commit it.", declineLabel: "Cancel", declineReply: "No, don't commit yet." },
  { pattern: /\bdeploy\b/i, label: "Deploy", confirmReply: "Yes, deploy it.", declineLabel: "Cancel", declineReply: "No, don't deploy." },
  { pattern: /\bdelete\b/i, label: "Delete", confirmReply: "Yes, delete it.", declineLabel: "Cancel", declineReply: "No, keep it." },
  { pattern: /\brestart\b/i, label: "Restart", confirmReply: "Yes, restart it.", declineLabel: "Cancel", declineReply: "No, don't restart." },
  { pattern: /\bapply\b/i, label: "Apply", confirmReply: "Yes, apply it.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\brun\b/i, label: "Run", confirmReply: "Yes, run it.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\bcreate\b/i, label: "Create", confirmReply: "Yes, create it.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\bupdate\b/i, label: "Update", confirmReply: "Yes, update it.", declineLabel: "Cancel", declineReply: "No, hold off." },
  { pattern: /\binstall\b/i, label: "Install", confirmReply: "Yes, install it.", declineLabel: "Cancel", declineReply: "No, hold off." }
];

const SHORT_STANDALONE_CONFIRM = /^(?:(?:go\s+ahead(?:\s+and)?|ready\s+to|good\s+to|ok(?:ay)?\s+to)\s+)?(send|post|publish|reply|submit|share|commit\s+and\s+push|commit|push|merge|deploy|delete|restart|apply|run|create|update|install|proceed|continue|confirm|approve)(?:\s+(?:it|this|that|now|them))?\s*\?$/i;

const LEAD_IN_CONFIRM = /^(?:should\s+i|shall\s+i|want\s+me\s+to|do\s+you\s+want\s+me\s+to|would\s+you\s+like\s+me\s+to|ready\s+for\s+me\s+to|ok(?:ay)?\s+(?:if\s+i|to)|can\s+i|may\s+i)\s+.+\?$/i;

const GENERAL_APPROVAL_CONFIRM = /^(?:proceed|continue|go\s+ahead|confirm|approve|sound\s+good|sounds\s+good|looks\s+good|look\s+good|does\s+that\s+look\s+(?:good|right|ok(?:ay)?)|is\s+that\s+(?:good|ok(?:ay)?|right))\s*\?$/i;

function stripMarkdownWrapper(line: string): string {
  return line
    .replace(/^>\s*/, "")
    .replace(/[*_`~]/g, "")
    .trim();
}

function endsInsideCodeFence(text: string): boolean {
  const fences = text.match(/^```/gm);
  return Boolean(fences && fences.length % 2 === 1);
}

function trailingQuestion(line: string): string {
  const withoutTrailingSpace = line.trim();
  const sentenceSplit = withoutTrailingSpace.split(/(?<=[.!])\s+/);
  return sentenceSplit.at(-1)?.trim() ?? withoutTrailingSpace;
}

/**
 * Detects a clear trailing confirmation question in an assistant message (e.g. "Send?", "Should I deploy this?",
 * "Proceed?") and returns one-click reply buttons. Returns null for open-ended or multi-choice questions.
 */
export function detectQuickConfirmActions(text: string): QuickConfirmAction[] | null {
  const trimmed = text.trim();
  if (!trimmed || endsInsideCodeFence(trimmed)) return null;
  const lines = trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const rawLast = lines.at(-1);
  if (!rawLast || rawLast.startsWith("```")) return null;
  const lastLine = trailingQuestion(stripMarkdownWrapper(rawLast));
  if (!lastLine.endsWith("?") || lastLine.length > MAX_PROMPT_LINE_CHARS) return null;
  if (OPEN_ENDED_START.test(lastLine)) return null;
  if (CHOICE_OR_PATTERN.test(lastLine) && !YES_NO_OR_PATTERN.test(lastLine)) return null;

  const isStandalone = SHORT_STANDALONE_CONFIRM.test(lastLine);
  const isLeadIn = LEAD_IN_CONFIRM.test(lastLine);
  const isGeneral = GENERAL_APPROVAL_CONFIRM.test(lastLine);
  if (!isStandalone && !isLeadIn && !isGeneral) return null;

  for (const verb of ACTION_VERBS) {
    if (verb.pattern.test(lastLine)) {
      return [
        { id: "confirm", label: verb.label, reply: verb.confirmReply, intent: "confirm" },
        { id: "decline", label: verb.declineLabel, reply: verb.declineReply, intent: "decline" }
      ];
    }
  }

  return [
    { id: "confirm", label: /\bproceed\b/i.test(lastLine) ? "Proceed" : /\bcontinue\b/i.test(lastLine) ? "Continue" : "Yes", reply: "Yes, go ahead.", intent: "confirm" },
    { id: "decline", label: "No", reply: "No, hold off.", intent: "decline" }
  ];
}
