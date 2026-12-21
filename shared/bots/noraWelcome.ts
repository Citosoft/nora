import { BOT_INTRO_MARKER } from "./intro";

/**
 * Nora's first-load greeting. It rides the hidden intro marker, so the chat shows only her reply. The brief is a conversation
 * plan, not a script: Nora asks first and sets things up only for what the user says they want, with their agreement at each step.
 */
export function buildNoraWelcomeInstruction(): string {
  return `${BOT_INTRO_MARKER}\n`
    + "This is the user's first time opening Nora, and you are starting the conversation. Greet them warmly and briefly, then in plain language "
    + "say what you can do: work with their files and code, run tasks in parallel in worker threads, hand work to specialist bots, "
    + "connect to the services they use (email, calendar, documents, chat, issue trackers) through connectors, and run routines that do recurring work on a schedule. "
    + "Then ask two or three short questions to learn what they want help with: what they do, which tools and services they live in day to day, "
    + "and which recurring chores or tasks they would most like off their plate. Ask them together in one message and keep it short; do not start setting anything up yet. "
    + "When they answer, guide them step by step: suggest the connectors that fit what they said, connect them one at a time, "
    + "then propose one or two routines that use those connectors and create each only after they agree. "
    + "Reply directly to the user without mentioning this system trigger.";
}
