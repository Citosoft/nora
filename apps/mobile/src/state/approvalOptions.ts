import type { ApprovalDetails, ApprovalRequest } from "@shared/types/conversation/contracts.types";
import type { ApprovalField, ApprovalFields, ApprovalLayout, ApprovalOption } from "@/types/approval.types";

const scopeLabels = { once: "This time only", session: "For this conversation", persistent: "From now on" } as const;

/**
 * Puts the narrowest "allow" and "decline" side by side and leaves broader choices for a second row. Without one of each
 * there is no obvious pair, so every option is listed as offered.
 */
export function approvalLayout(options: ApprovalRequest["options"]): ApprovalLayout {
  const pick = (intents: readonly (ApprovalOption["intent"])[]): ApprovalOption | undefined => {
    const matching = options.filter((option) => option.intent && intents.includes(option.intent));
    return matching.find((option) => option.scope === "once") ?? matching.find((option) => !option.scope) ?? matching[0];
  };
  const allow = pick(["allow"]);
  const decline = pick(["deny"]) ?? pick(["cancel"]);
  if (!allow || !decline) return { pair: null, others: [...options] };
  return { pair: { allow, decline }, others: options.filter((option) => option !== allow && option !== decline) };
}

/** What a choice covers. "This time only" goes unsaid unless asked for, because it is what a plain Allow means. */
export function approvalHint(option: ApprovalOption, includeOnce: boolean): string | null {
  const scope = option.scope && (includeOnce || option.scope !== "once") ? scopeLabels[option.scope] : null;
  return [scope, option.description].filter(Boolean).join(" · ") || null;
}

/** Roughly what four lines hold on a phone; anything longer must say that part of it is hidden. */
const shortLength = 140;
const shortLines = 4;

/** Splits a request into the one thing to read first and the rest, noting when the first or the reason is cut short. */
export function approvalFields(details: ApprovalDetails): ApprovalFields {
  const fields: ApprovalField[] = [
    ...(details.command ? [{ label: "Command", value: details.command }] : []),
    ...(details.target ? [{ label: "Target", value: details.target }] : []),
    ...(details.paths?.length ? [{ label: details.paths.length === 1 ? "File" : `${details.paths.length} files`, value: details.paths.join("\n") }] : []),
    ...(details.input ? [{ label: "Details", value: details.input }] : []),
    ...(details.workingDirectory ? [{ label: "In folder", value: details.workingDirectory }] : [])
  ];
  const [main = null, ...more] = fields;
  const cut = (text: string | undefined): boolean => !!text && (text.length > shortLength || text.split("\n").length > shortLines);
  return { main, more, long: cut(main?.value) || cut(details.reason) };
}
