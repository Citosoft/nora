import { REMOTE_API_VERSION } from "@shared/remote-access/constants";
import type { RuntimeCapability, RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { CapabilityGate, RuntimeCompatibility } from "@shared/types/remote-access/client/runtimeSession.types";

/** The capability handshake: an API version mismatch disables everything; a missing capability disables its feature. */
export function evaluateCompatibility(info: RuntimeInfo): RuntimeCompatibility {
  if (info.apiVersion > REMOTE_API_VERSION) {
    return { compatible: false, message: "This computer runs a newer version of Nora. Reload this page (or update the app) to use it." };
  }
  if (info.apiVersion < REMOTE_API_VERSION) {
    return { compatible: false, message: "This computer runs an older version of Nora. Update Nora Desktop on it to connect." };
  }
  return { compatible: true, message: null };
}

const capabilityExplanations: Record<RuntimeCapability, string> = {
  "conversations.read": "This computer's Nora can't share conversations remotely yet.",
  "conversations.create": "Starting new conversations remotely needs a newer Nora Desktop.",
  "attachments.upload": "Update Nora Desktop on this computer to send photos and files from your phone.",
  "messages.attachments": "Update Nora Desktop on this computer to send photos and files from your phone.",
  "messages.send": "Sending messages remotely needs a newer Nora Desktop.",
  "actions.decide": "Approving actions remotely needs a newer Nora Desktop. Approve them on the computer instead.",
  "tasks.cancel": "Stopping tasks remotely needs a newer Nora Desktop.",
  "tasks.list": "The activity list needs a newer Nora Desktop.",
  "events.replay": "Catching up on missed updates needs a newer Nora Desktop; the app reloads instead.",
  "settings.manage": "Update Nora on this computer to edit its settings.",
  "providers.configure": "Update Nora on this computer to choose models, permissions and reasoning from your phone.",
  "bots.manage": "Update Nora on this computer to create and edit bots.",
  "bots.chat": "Chatting with bots remotely needs a newer Nora Desktop.",
  "inbox.read": "The full inbox needs a newer Nora Desktop; only approvals and questions show here.",
  "inbox.update": "Marking inbox items read or done needs a newer Nora Desktop.",
  "providers.usage": "Update Nora Desktop on this computer to see plan usage and reset times here.",
  "bots.routines": "Update Nora Desktop on this computer to see each bot's routines and choose which bots notify you.",
  "bots.notifications": "Update Nora Desktop on this computer to choose which bots notify you.",
  "conversations.update": "Update Nora Desktop on this computer to rename and archive chats from your phone.",
  "org.approvals": "Update Nora Desktop on this computer to answer organisation approvals from your phone.",
  "org.threads": "Update Nora Desktop on this computer to read and reply to shared threads from your phone.",
  "threads.control": "Update Nora Desktop on this computer to control its threads from another desktop.",
  "agents.sign-in": "Update Nora on that computer to sign in its agents from here.",
  "software.update": "Update Nora on that computer to manage its updates from here.",
  "workspace.files": "Update Nora on that computer to use its files from here.",
  "workspace.terminals": "Terminals on that computer cannot be used from here.",
  "bots.definitions": "Update Nora on that computer to create and change its bots from here.",
  "routines.manage": "Update Nora on that computer to manage its routines from here.",
  "bots.allowance": "Bots are not limited on that computer.",
  "workspaces.add": "Update Nora on that computer to add workspaces to it from here.",
  "connectors.manage": "Update Nora on this computer to connect services and approve emails from here.",
  realtime: "Live updates need a newer Nora Desktop. Pull to refresh to see changes."
};

export function capabilityGate(info: RuntimeInfo | null, capability: RuntimeCapability): CapabilityGate {
  if (!info) return { enabled: false, reason: "Connecting to your computer…" };
  const compatibility = evaluateCompatibility(info);
  if (!compatibility.compatible) return { enabled: false, reason: compatibility.message };
  return info.capabilities.includes(capability) ? { enabled: true, reason: null } : { enabled: false, reason: capabilityExplanations[capability] };
}
