export type RuntimeRoute =
  | { kind: "attachment-upload" | "settings" | "settings-update" | "bot-settings" | "bot-save" | "info" | "provider-options" | "provider-usage" | "projects" | "bots" | "conversations" | "create" | "tasks" | "events" | "ticket" | "inbox" | "inbox-command" | "inbox-org-approval" | "inbox-org-thread" | "inbox-org-thread-reply" }
  | { kind: "conversation" | "timeline" | "send" | "update-conversation" | "decision" | "cancel" | "bot-chat" | "bot-routines" | "bot-routine-action" | "bot-notifications" | "bot-notifications-update"; id: string };
