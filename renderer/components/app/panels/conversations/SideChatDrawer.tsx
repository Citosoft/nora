import { bindingModelName } from "@shared/providers/modelName";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, ExternalLink, Lock, MessageSquareDashed, RotateCcw, Square, X } from "lucide-react";
import { buildSideChatContextPrompt } from "@shared/conversations/sideChat";
import type { RequestResponse } from "@shared/types/conversation/contracts.types";
import { useNativeConversation } from "@/components/app/hooks/useNativeConversation";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { SideChatDrawerProps } from "@/components/app/types/sideChat.types";
import { Button } from "@/components/ui/button";
import { NativeRequestStack } from "./NativeRequestStack";
import type { ComposerEditorHandle } from "@/components/app/types/composerEditor.types";
import { ComposerEditor } from "./ComposerEditor";
import { NativeTimeline } from "./NativeTimeline";

/** Ephemeral side chat (/btw) docked inside a thread so users can ask tangents without polluting main context. */
export function SideChatDrawer({
  open,
  client,
  parentConversationId,
  parentTitle,
  workspace,
  provider,
  role,
  recentMessages,
  pendingPrompt,
  onConsumePendingPrompt,
  onPromoteToThread,
  onClose
}: SideChatDrawerProps) {
  const [sideConversationId, setSideConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<ComposerEditorHandle>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { view } = useNativeConversation({ client, conversationId: sideConversationId });
  const activeRun = view?.header.activeRuns[0] ?? null;
  const pendingRequests = view?.header.pendingRequests ?? [];

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [view?.items.length, pendingRequests.length]);

  const archiveSideChat = useCallback((id: string | null): void => {
    if (!id) return;
    void client.execute({ kind: "archive", commandId: crypto.randomUUID(), conversationId: id }).catch(() => {});
  }, [client]);

  const sendMessage = useCallback(async (text: string): Promise<void> => {
    if (!text.trim() || sending) return;
    if (!provider) {
      setError("Select a model before starting a side chat.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      let targetId = sideConversationId;
      let instruction = text;
      if (!targetId) {
        const nextId = crypto.randomUUID();
        const readOnlyWorkspace = { ...workspace, access: "read" as const };
        await client.execute({
          kind: "create",
          commandId: crypto.randomUUID(),
          conversationId: nextId,
          title: `Side chat: ${text.trim().slice(0, 60)}`,
          source: { kind: "side-chat" },
          workspace: readOnlyWorkspace,
          provider,
          parentId: parentConversationId,
          role: role ?? { id: "general" }
        });
        targetId = nextId;
        setSideConversationId(nextId);
        instruction = buildSideChatContextPrompt(text, parentTitle, recentMessages);
      }
      await client.execute({
        kind: "submit",
        commandId: crypto.randomUUID(),
        conversationId: targetId,
        runId: crypto.randomUUID(),
        instruction,
        chatText: text
      });
      setDraft("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send side chat message.");
    } finally {
      setSending(false);
    }
  }, [client, parentConversationId, parentTitle, provider, recentMessages, role, sending, sideConversationId, workspace]);

  useEffect(() => {
    if (!open || !pendingPrompt) return;
    const promptText = pendingPrompt.text;
    onConsumePendingPrompt();
    if (promptText.trim()) {
      void sendMessage(promptText);
    }
  }, [open, pendingPrompt, onConsumePendingPrompt, sendMessage]);

  const handleClose = (): void => {
    archiveSideChat(sideConversationId);
    setSideConversationId(null);
    setDraft("");
    setError(null);
    onClose();
  };

  const handleReset = (): void => {
    archiveSideChat(sideConversationId);
    setSideConversationId(null);
    setDraft("");
    setError(null);
    inputRef.current?.focus();
  };

  const handlePromote = (): void => {
    if (!sideConversationId || !onPromoteToThread) return;
    const id = sideConversationId;
    setSideConversationId(null);
    setDraft("");
    setError(null);
    onClose();
    onPromoteToThread(id);
  };

  const handleStop = (): void => {
    if (!activeRun) return;
    void client.execute({
      kind: "interrupt",
      commandId: crypto.randomUUID(),
      conversationId: activeRun.conversationId,
      runId: activeRun.id
    });
  };

  const handleRespond = async (requestId: string, response: RequestResponse): Promise<void> => {
    if (!sideConversationId) return;
    await client.execute({
      kind: "respond",
      commandId: crypto.randomUUID(),
      conversationId: sideConversationId,
      requestId,
      response
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      handleClose();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage(draft);
    }
  };

  if (!open) return null;

  return (
    <aside
      aria-label="Side chat"
      className="my-2 mr-2 flex min-h-0 w-[min(27rem,44vw)] min-w-[20rem] shrink-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card/95 shadow-lg backdrop-blur-md"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/70 text-muted-foreground">
            <MessageSquareDashed className="size-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-xs font-semibold text-foreground">Side chat</h2>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">/btw</span>
            </div>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <Lock className="size-2.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>Read-only · won’t affect main thread</span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {sideConversationId && onPromoteToThread && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label="Open side chat as full thread"
              tooltip="Open as thread"
              onClick={handlePromote}
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          {sideConversationId && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label="Start fresh side chat"
              tooltip="Clear side chat"
              onClick={handleReset}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 text-muted-foreground hover:text-foreground"
            aria-label="Close side chat"
            tooltip="Close (Esc)"
            onClick={handleClose}
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pl-4 pr-7 py-4 text-[13.5px]">
        {view?.items.length ? (
          <NativeTimeline items={view.items} runs={view.runHistory.runs} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 px-4 py-8 text-center">
            <span className="flex size-10 items-center justify-center rounded-xl border border-border/60 bg-muted/40 text-muted-foreground">
              <MessageSquareDashed className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-foreground">Quick side chat</p>
            <p className="max-w-[16rem] text-xs leading-relaxed text-muted-foreground">
              Ask a tangent, check an assumption, or brainstorm without interrupting your main thread.
            </p>
          </div>
        )}
      </div>

      {pendingRequests.length > 0 && (
        <div className="shrink-0 border-t border-border/60 bg-muted/20 px-3 py-2.5">
          <NativeRequestStack requests={pendingRequests} busy={sending} visible={open} onRespond={handleRespond} />
        </div>
      )}

      <div className="shrink-0 p-3 pt-2">
        {error && <p role="alert" className="mb-2 text-xs text-destructive">{error}</p>}
        <div className="rounded-xl border border-border/70 bg-background/70 p-2 shadow-sm transition focus-within:border-border focus-within:ring-1 focus-within:ring-ring/30">
          <ComposerEditor
            inputRef={inputRef}
            aria-label="Side chat message"
            value={draft}
            disabled={sending}
            placeholder="Ask a side question…"
            className="block max-h-36 min-h-[2.75rem] px-1.5 py-1 text-foreground"
            onValueChange={setDraft}
            onKeyDown={handleKeyDown}
          />
          <div className="mt-1 flex items-center justify-between gap-2 border-t border-border/40 pt-1.5">
            <div className="flex min-w-0 items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
              {provider && (
                <>
                  <AgentToolIcon connection={provider.connection} toolId={provider.kind} label="" className="size-3.5 shrink-0" />
                  <span className="truncate">{bindingModelName(provider)}</span>
                </>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[10px] text-muted-foreground/70">Esc to close</span>
              {activeRun ? (
                <Button type="button" size="icon" variant="outline" className="size-7 rounded-lg" aria-label="Stop side chat" onClick={handleStop}>
                  <Square className="size-3 fill-current" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="icon"
                  className="size-7 rounded-lg"
                  disabled={sending || !draft.trim()}
                  aria-label="Send side chat message"
                  onClick={() => void sendMessage(draft)}
                >
                  <ArrowUp className="size-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
