import { useEffect, useState } from "react";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ChatActionTarget, ChatMenuApi } from "@/types/chatActions.types";
import { useConversationUpdate } from "./useConversationUpdate";

/** Rename and archive for a chat: the choices to offer, and the state of the dialogs they lead to. */
export function useChatMenu(session: RuntimeSession): ChatMenuApi {
  const { update, busy, error, clearError } = useConversationUpdate(session);
  const [renaming, setRenaming] = useState<ChatActionTarget | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState("");
  useEffect(() => { if (renaming) setTitle(renaming.conversation.title); }, [renaming]);

  const run = async (conversationId: string, kind: "archive" | "unarchive"): Promise<void> => { setFailed(!await update(conversationId, { kind })); };
  const rename = async (): Promise<void> => {
    const next = title.trim();
    if (!renaming || !next) return;
    if (next === renaming.conversation.title || await update(renaming.conversation.id, { kind: "rename", title: next })) setRenaming(null);
  };
  return {
    menuFor: (target) => {
      const { conversation, busy: working } = target;
      return {
        title: conversation.title,
        message: working && !conversation.archivedAt ? "You can archive this chat once its task has finished." : undefined,
        options: [
          { afterDismiss: true, label: "Rename", icon: "pencil-outline", onPress: () => { clearError(); setRenaming(target); } },
          ...(conversation.archivedAt ? [{ label: "Unarchive", icon: "arrow-undo-outline" as const, afterDismiss: true, onPress: () => void run(conversation.id, "unarchive") }]
            : working ? [] : [{ label: "Archive", icon: "archive-outline" as const, afterDismiss: true, onPress: () => void run(conversation.id, "archive") }])
        ]
      };
    },
    dialogs: {
      renaming, title, onTitle: setTitle, onRename: () => void rename(), onCancelRename: () => setRenaming(null),
      busy, error, failed, onDismissFailure: () => setFailed(false)
    }
  };
}
