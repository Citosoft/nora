import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import type { HelpItem, HelpPage, HelpPoint, HelpTopicId } from "@/types/help.types";
import type { InstallContext } from "@/types/platform.types";
import { installInstructions } from "./installInstructions";

/** How a computer appears in the app; also shown wherever there are no computers yet. */
export const connectComputerSteps: readonly HelpItem[] = [
  { title: "Sign in on your computer", text: "Open Nora Desktop and sign in with this same account." },
  { title: `Turn on ${NORA_RELAY_NAME}`, text: `Go to Settings → ${NORA_RELAY_NAME} and turn on “Enable ${NORA_RELAY_NAME}”.` },
  { title: "Keep it awake", text: "The computer must be on and online. You can close Nora's window: it keeps running in the menu bar or system tray." }
];

/** Plain statements of how remote access works; kept factual (no end-to-end encryption claims). */
const privacyPoints: readonly HelpPoint[] = [
  { icon: "desktop-outline", title: "Your work stays on your computer", text: "Conversations, files and agent work live on your own computer. Nora doesn't store them." },
  { icon: "cloud-outline", title: "Traffic goes through Cloudflare", text: "The app reaches your computer through Cloudflare's network over an encrypted connection. It is not end-to-end encrypted: Cloudflare carries the traffic." },
  { icon: "people-outline", title: "Only your account can connect", text: "Every device signed in to your account can reach your computers. Actions that need approval still ask you first." },
  { icon: "phone-portrait-outline", title: "What this device keeps", text: "Your preferences, your computers' names and addresses, unsent drafts and messages that haven't been delivered yet. Sign-in is handled by Clerk." },
  { icon: "mic-outline", title: "Dictation", text: "Your phone or browser turns speech into text and may send audio to its maker, such as Apple or Google. Nora only receives the text." },
  { icon: "power-outline", title: "Turning it off", text: `Turn off ${NORA_RELAY_NAME} in Nora Desktop → Settings → ${NORA_RELAY_NAME}, or remove the computer in this app.` },
  { icon: "key-outline", title: "If someone else is signed in", text: "Sign out of other sessions from your account settings in Nora Desktop." }
];

function homeScreenPoints(context: InstallContext): readonly HelpPoint[] {
  return [
    context.kind === "installed" ? { icon: "checkmark-circle-outline", title: "Already added", text: "Nora is on your Home Screen." }
      : { icon: "add-circle-outline", title: "How to add it", text: installInstructions(context) ?? "Add Nora from your browser's menu." },
    { icon: "expand-outline", title: "Opens like an app", text: "It starts faster and fills the screen. Agents still run on your computer." },
    { icon: "notifications-outline", title: "Notifications", text: "These need the Nora app for iPhone or Android." }
  ];
}

/** The page for a topic in the address, or null when there is no such topic. */
export function helpPage(topic: string, context: InstallContext): HelpPage | null {
  switch (topic as HelpTopicId) {
    case "connect-computer":
      return { title: "Connect a computer", intro: "Your computer appears here by itself. There are no codes to enter.", body: { kind: "steps", steps: connectComputerSteps } };
    case "privacy":
      return { title: "Privacy and security", intro: "Where your work lives, and who can reach it.", body: { kind: "points", points: privacyPoints } };
    case "home-screen":
      return { title: "Add to Home Screen", intro: "Keep Nora one tap away.", body: { kind: "points", points: homeScreenPoints(context) } };
    default:
      return null;
  }
}
