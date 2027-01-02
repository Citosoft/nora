import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { HelpTopicId } from "@/types/help.types";

/** Href builders so screens never assemble route strings by hand. */
export const routes = Object.freeze({
  home: "/" as const,
  signIn: "/sign-in" as const,
  dashboard: "/dashboard" as const,
  computers: "/computers" as const,
  addServer: "/add-server" as const,
  settings: "/settings" as const,
  about: "/about" as const,
  help: (topic: HelpTopicId) => `/help/${topic}` as const,
  /** Every bot on a computer; `createBot` opens the editor over it. */
  bots: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}/bots`,
  createBot: (runtimeId: string, workspaceId: string | null = null) =>
    `/runtimes/${encodeURIComponent(runtimeId)}/bots?create=1${workspaceId ? `&workspaceId=${encodeURIComponent(workspaceId)}` : ""}`,
  /** Who a bot is, with its settings a tap away. */
  botProfile: (runtimeId: string, botId: string, scope: RemoteBot["scope"]) =>
    `/runtimes/${encodeURIComponent(runtimeId)}/bot-profile/${encodeURIComponent(botId)}${scope.kind === "workspace" ? `?workspaceId=${encodeURIComponent(scope.workspaceId)}` : ""}`,
  runtimeSettings: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}/settings`,
  runtime: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}`,
  newConversation: (runtimeId: string, projectId?: string | null) =>
    `/runtimes/${encodeURIComponent(runtimeId)}/new${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`,
  /** A bot's chat: its saved conversation when it has one, otherwise the screen that starts it. */
  botChat: (runtimeId: string, botId: string, scope: RemoteBot["scope"]) =>
    `/runtimes/${encodeURIComponent(runtimeId)}/bots/${encodeURIComponent(botId)}${scope.kind === "workspace" ? `?workspaceId=${encodeURIComponent(scope.workspaceId)}` : ""}`,
  /** The agents on a computer: installing, signing in and updating them. */
  agents: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}/agents`,
  projects: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}/projects`,
  usage: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}/usage`,
  inbox: (runtimeId: string) => `/runtimes/${encodeURIComponent(runtimeId)}/inbox`,
  conversation: (runtimeId: string, conversationId: string) =>
    `/runtimes/${encodeURIComponent(runtimeId)}/conversations/${encodeURIComponent(conversationId)}`
});
