import { REMOTE_ATTACHMENT_ROUTE } from "@shared/remote-access/attachments";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { RuntimeRoute } from "@main/types/remote-access/http/routes.types";
import { RuntimeFailure } from "./failure";

const BOT_PROFILE_PATH = /^\/v1\/bots\/([^/]+)\/(routines|notifications)$/;

export function matchRuntimeRoute(method: string, pathname: string): RuntimeRoute {
  if (method === "GET") {
    switch (pathname) {
      case "/v1/runtime/info": return { kind: "info" };
      case "/v1/provider-options": return { kind: "provider-options" };
      case "/v1/provider-usage": return { kind: "provider-usage" };
      case "/v1/projects": return { kind: "projects" };
      case "/v1/settings": return { kind: "settings" };
      case "/v1/bot-settings": return { kind: "bot-settings" };
      case "/v1/bots": return { kind: "bots" };
      case "/v1/conversations": return { kind: "conversations" };
      case "/v1/tasks": return { kind: "tasks" };
      case "/v1/inbox": return { kind: "inbox" };
      case "/v1/inbox/org-thread": return { kind: "inbox-org-thread" };
      case "/v1/events": return { kind: "events" };
      case RUNTIME_ROUTES.threadHost: return { kind: "thread-host" };
    }
    const match = /^\/v1\/conversations\/([^/]+)(\/timeline)?$/.exec(pathname);
    if (match) return { kind: match[2] ? "timeline" : "conversation", id: decodeURIComponent(match[1]) };
    const profile = BOT_PROFILE_PATH.exec(pathname);
    if (profile) return { kind: profile[2] === "routines" ? "bot-routines" : "bot-notifications", id: decodeURIComponent(profile[1]) };
  }
  if (method === "POST") {
    if (pathname === REMOTE_ATTACHMENT_ROUTE) return { kind: "attachment-upload" };
    if (pathname === "/v1/settings") return { kind: "settings-update" };
    if (pathname === "/v1/bot-settings") return { kind: "bot-save" };
    if (pathname === "/v1/conversations") return { kind: "create" };
    if (pathname === "/v1/realtime/ticket") return { kind: "ticket" };
    if (pathname === "/v1/inbox") return { kind: "inbox-command" };
    if (pathname === "/v1/inbox/org-approval") return { kind: "inbox-org-approval" };
    if (pathname === "/v1/inbox/org-thread-reply") return { kind: "inbox-org-thread-reply" };
    if (pathname === RUNTIME_ROUTES.threadExecute) return { kind: "thread-execute" };
    if (pathname === RUNTIME_ROUTES.threadRead) return { kind: "thread-read" };
    if (pathname === RUNTIME_ROUTES.software) return { kind: "software" };
    if (pathname === RUNTIME_ROUTES.connectors) return { kind: "connectors" };
    if (pathname === RUNTIME_ROUTES.agentAccounts) return { kind: "agent-accounts" };
    if (pathname === RUNTIME_ROUTES.workbench) return { kind: "workbench" };
    if (pathname === RUNTIME_ROUTES.botDefinitions) return { kind: "bot-definitions" };
    if (pathname === RUNTIME_ROUTES.botAllowance) return { kind: "bot-allowance" };
    if (pathname === RUNTIME_ROUTES.computerRoutines) return { kind: "computer-routines" };
    if (pathname === RUNTIME_ROUTES.workspaces) return { kind: "workspaces" };
    const send = /^\/v1\/conversations\/([^/]+)\/messages$/.exec(pathname);
    if (send) return { kind: "send", id: decodeURIComponent(send[1]) };
    const update = /^\/v1\/conversations\/([^/]+)\/update$/.exec(pathname);
    if (update) return { kind: "update-conversation", id: decodeURIComponent(update[1]) };
    const decision = /^\/v1\/actions\/([^/]+)\/decision$/.exec(pathname);
    if (decision) return { kind: "decision", id: decodeURIComponent(decision[1]) };
    const botChat = /^\/v1\/bots\/([^/]+)\/chat$/.exec(pathname);
    if (botChat) return { kind: "bot-chat", id: decodeURIComponent(botChat[1]) };
    const profile = BOT_PROFILE_PATH.exec(pathname);
    if (profile) return { kind: profile[2] === "routines" ? "bot-routine-action" : "bot-notifications-update", id: decodeURIComponent(profile[1]) };
    const cancel = /^\/v1\/tasks\/([^/]+)\/cancel$/.exec(pathname);
    if (cancel) return { kind: "cancel", id: decodeURIComponent(cancel[1]) };
  }
  throw new RuntimeFailure("not-found", "This runtime endpoint does not exist.");
}
