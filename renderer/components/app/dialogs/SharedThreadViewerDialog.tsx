import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Link2, LogOut, Send, User, Users } from "lucide-react";
import { buildThreadWebLink } from "@shared/org-server/threadLinks";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { organizationClient } from "@/components/app/clients/organizationClient";
import { useAccount } from "@/components/app/hooks/useAccount";
import { useActiveOrgMembers } from "@/components/app/hooks/useActiveOrgMembers";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { extractMentionedOrgMembers, memberMentionLabel } from "@/components/app/logic/organizations/sharedThreadSync";
import { NativeComposerInput } from "@/components/app/panels/conversations/NativeComposerInput";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ComposerEditorHandle } from "@/components/app/types/composerEditor.types";
import type { LocalSharedThreadTarget } from "@/components/app/types/sharedThreads.types";
import type { SharedThreadMessage, SharedThreadSummary } from "@shared/types/org-server/threads.types";

interface SharedThreadViewerDialogProps {
  readonly target: LocalSharedThreadTarget | null;
  readonly onClose: () => void;
}

/**
 * Full-height read-and-reply viewer for a shared organisation thread. Lets teammates read the synced
 * conversation history and post human replies (with `@teammate` autocomplete) without triggering
 * execution on the owner's machine.
 */
export function SharedThreadViewerDialog({ target, onClose }: SharedThreadViewerDialogProps) {
  const account = useAccount();
  const currentUserId = account.status === "signed-in" ? account.user.id : null;
  const orgPorts = useOptionalOrganizationPorts();
  const run = orgPorts?.run;
  const orgMembers = useActiveOrgMembers(Boolean(target));

  const otherMembers = useMemo(
    () => (currentUserId ? orgMembers.members.filter((member) => member.userId !== currentUserId) : orgMembers.members),
    [orgMembers.members, currentUserId]
  );
  const mentionOptions = useMemo(
    () => otherMembers.map((member) => ({
      id: `member:${member.userId}`,
      name: memberMentionLabel(member),
      detail: member.email ?? "Teammate",
      kind: "member" as const,
      icon: <User className="size-4 shrink-0 text-primary" aria-hidden="true" />
    })),
    [otherMembers]
  );

  const [thread, setThread] = useState<SharedThreadSummary | null>(null);
  const [messages, setMessages] = useState<SharedThreadMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [unshared, setUnshared] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const composerRef = useRef<ComposerEditorHandle | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const loadThread = useCallback(async () => {
    if (!target || !run) return;
    setLoading(true);
    setError(null);
    setUnshared(false);
    try {
      const outcome = await run(target.server, {
        kind: "get-thread",
        orgId: target.orgId,
        threadId: target.threadId
      });
      if (!outcome.ok) {
        if (outcome.code === "not-found") setUnshared(true);
        else setError(outcome.message);
        return;
      }
      setThread(outcome.value.thread);
      setMessages(outcome.value.messages);
      if (outcome.value.thread.unreadCount > 0) {
        void run(target.server, {
          kind: "mark-thread-read",
          orgId: target.orgId,
          threadId: target.threadId,
          input: { lastReadSeq: outcome.value.thread.latestSeq }
        }).catch(() => undefined);
      }
    } finally {
      setLoading(false);
    }
  }, [target, run]);

  useEffect(() => {
    if (!target) {
      setThread(null);
      setMessages([]);
      setDraft("");
      setError(null);
      setUnshared(false);
      return;
    }
    void loadThread();
    return organizationClient.onEvent((envelope) => {
      if (envelope.server !== target.server || envelope.orgId !== target.orgId) return;
      if (envelope.event.type !== "thread-updated" || envelope.event.threadId !== target.threadId) return;
      if (envelope.event.deleted) {
        setUnshared(true);
        return;
      }
      void loadThread();
    });
  }, [target, loadThread]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const sendReply = async (): Promise<void> => {
    if (!target || !run || !draft.trim() || sending || unshared) return;
    setSending(true);
    setError(null);
    try {
      const mentioned = extractMentionedOrgMembers(draft, otherMembers).map((member) => member.userId);
      const outcome = await run(target.server, {
        kind: "post-thread-messages",
        orgId: target.orgId,
        threadId: target.threadId,
        input: {
          messages: [{
            clientMsgId: `reply:${crypto.randomUUID()}`,
            authorKind: "user",
            body: draft.trim(),
            mentions: mentioned
          }]
        }
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      setDraft("");
      setThread(outcome.value.thread);
      setMessages((current) => {
        const bySeq = new Map<number, SharedThreadMessage>();
        for (const msg of current) bySeq.set(msg.seq, msg);
        for (const msg of outcome.value.messages) bySeq.set(msg.seq, msg);
        return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
      });
    } finally {
      setSending(false);
    }
  };

  const leaveThread = async (): Promise<void> => {
    if (!target || !run || !currentUserId || leaving) return;
    setLeaving(true);
    setError(null);
    try {
      const outcome = await run(target.server, {
        kind: "remove-thread-participant",
        orgId: target.orgId,
        threadId: target.threadId,
        userId: currentUserId
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      onClose();
    } finally {
      setLeaving(false);
    }
  };

  const copyLink = (): void => {
    if (!target) return;
    const url = buildThreadWebLink(target);
    void noraSystemClient.copyText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => undefined);
  };

  const canLeave = Boolean(thread && currentUserId && thread.ownerId !== currentUserId && !unshared);

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
        <div className="border-b px-5 py-4">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-6">
              <div className="flex min-w-0 items-center gap-2.5">
                {thread?.botAvatar
                  ? <BotAvatar avatar={thread.botAvatar} size={24} />
                  : <Users className="size-4 shrink-0 text-primary" aria-hidden="true" />}
                <DialogTitle className="truncate text-base">{thread?.title ?? "Shared thread"}</DialogTitle>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {target && (
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={copyLink}>
                    {copied ? <Check className="mr-1 size-3.5" aria-hidden="true" /> : <Link2 className="mr-1 size-3.5" aria-hidden="true" />}
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                )}
                {canLeave && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                    disabled={leaving}
                    onClick={() => void leaveThread()}
                  >
                    <LogOut className="mr-1 size-3.5" aria-hidden="true" />
                    {leaving ? "Leaving…" : "Leave"}
                  </Button>
                )}
              </div>
            </div>
            <DialogDescription className="truncate text-xs">
              {thread
                ? `Participants: ${thread.participants.map((p) => p.name?.trim() || p.email?.trim() || p.userId).join(", ")}`
                : "Shared organisation thread"}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {loading && !messages.length && <p className="text-sm text-muted-foreground">Loading shared thread…</p>}
          {unshared && <p role="status" className="text-sm text-muted-foreground">This thread is no longer shared.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {messages.map((msg) => (
            <div
              key={msg.seq}
              className={msg.authorKind === "assistant"
                ? "rounded-lg border bg-card p-3.5"
                : "rounded-lg bg-muted/50 p-3.5"}
            >
              <div className="mb-1.5 flex items-center gap-2 text-xs">
                {msg.authorKind === "assistant" && msg.botAvatar && (
                  <BotAvatar avatar={msg.botAvatar} size={18} />
                )}
                <span className="font-medium text-foreground">{msg.authorName}</span>
                {msg.authorKind === "assistant" && (
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">AI</span>
                )}
                <span className="ml-auto text-[11px] text-muted-foreground">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <MarkdownRenderer className="min-w-0 break-words text-sm" allowHtml={false}>
                {msg.body}
              </MarkdownRenderer>
            </div>
          ))}
          <div ref={scrollEndRef} />
        </div>

        {!unshared && (
          <div className="border-t bg-background p-4">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 rounded-md border bg-card px-1 py-1 focus-within:ring-1 focus-within:ring-ring/30">
                <NativeComposerInput
                  layout="chat"
                  inputRef={composerRef}
                  value={draft}
                  disabled={sending || loading}
                  placeholder="Reply to the thread… (type @ to mention a teammate)"
                  suggestion={null}
                  mentions={mentionOptions.length > 0 ? mentionOptions : undefined}
                  onChange={setDraft}
                  onSubmit={() => void sendReply()}
                />
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 shrink-0 gap-1.5"
                disabled={!draft.trim() || sending || loading}
                onClick={() => void sendReply()}
              >
                <Send className="size-3.5" aria-hidden="true" />
                {sending ? "Sending…" : "Reply"}
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Replies are shared with the thread — the owner decides when to continue with Nora.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
