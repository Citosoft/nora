/** Internal prefix for a bot's proactive post-creation DM introduction run; hidden from chat transcripts and timelines. */
export const BOT_INTRO_MARKER = "[nora:bot-intro]";

export function isBotIntroPrompt(text: string): boolean {
  return text.trimStart().startsWith(BOT_INTRO_MARKER);
}

export function stripBotIntroMarker(text: string): string {
  const trimmed = text.trimStart();
  return trimmed.startsWith(BOT_INTRO_MARKER) ? trimmed.slice(BOT_INTRO_MARKER.length).trimStart() : text;
}

export function buildBotIntroInstruction(botName: string, role: string): string {
  const roleLine = role.trim() ? ` Your configured role is "${role.trim()}".` : "";
  return `${BOT_INTRO_MARKER}\n`
    + `You were just created as "${botName}".${roleLine} `
    + "Send a warm, concise opening direct message to introduce yourself to the user, explain how you can help, "
    + "and if BOOTSTRAP.md is active in your home folder, begin your guided onboarding by asking your first question. "
    + "Reply directly to the user without mentioning this system trigger.";
}
