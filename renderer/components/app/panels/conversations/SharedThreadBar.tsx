import { useState } from "react";
import { ArrowRight, Check, Link2, UserPlus, Users, X } from "lucide-react";
import { buildThreadWebLink } from "@shared/org-server/threadLinks";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { Button } from "@/components/ui/button";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { memberMentionLabel } from "@/components/app/logic/organizations/sharedThreadSync";
import type { LocalSharedThreadState, PendingThreadShare } from "@/components/app/types/sharedThreads.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";

interface SharedThreadBarProps {
  readonly sharedThread: LocalSharedThreadState;
  readonly availableMembers?: readonly OrgMember[];
  readonly pendingShare: PendingThreadShare | null;
  readonly canContinueWithNora: boolean;
  readonly onConfirmShare: () => void;
  readonly onCancelShare: () => void;
  readonly onContinueWithNora: () => void;
}

/**
 * Surfaces shared-thread status, participant management, first-time share confirmation, and inline
 * teammate replies with a one-click "Continue with Nora" handoff above the thread composer.
 */
export function SharedThreadBar({
  sharedThread,
  availableMembers = [],
  pendingShare,
  canContinueWithNora,
  onConfirmShare,
  onCancelShare,
  onContinueWithNora
}: SharedThreadBarProps) {
  const { link, thread, unfedMessages, busy, error } = sharedThread;
  const [copied, setCopied] = useState(false);

  if (!pendingShare && !thread && !error) return null;

  const participantIds = new Set(thread?.participants.map((p) => p.userId) ?? []);
  const addableMembers = availableMembers.filter((member) => !participantIds.has(member.userId));

  const copyLink = (): void => {
    if (!link) return;
    const url = buildThreadWebLink({ server: link.server, orgId: link.orgId, threadId: link.threadId });
    void noraSystemClient.copyText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => undefined);
  };

  return (
    <div className="space-y-2">
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

      {pendingShare && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium text-foreground">
                Share this thread with {pendingShare.mentionedMembers.map(memberMentionLabel).join(", ")}?
              </p>
              <p className="text-muted-foreground">
                Only invited teammates can view its history and post replies. Your local files, tools, and model stay on your machine — Nora will pause until you continue.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" disabled={busy} onClick={onCancelShare}>
                Cancel
              </Button>
              <Button type="button" size="sm" className="h-7 text-xs" disabled={busy} onClick={onConfirmShare}>
                {busy ? "Sharing…" : "Share & send"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {thread && (
        <div className="rounded-lg border bg-muted/30 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-muted-foreground">
              <Users className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span className="font-medium text-foreground">Shared</span>
              {thread.participants.map((participant) => {
                const label = participant.name?.trim() || participant.email?.trim() || participant.userId;
                return (
                  <span
                    key={participant.userId}
                    className="inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-[11px] text-foreground"
                  >
                    <span>{label}</span>
                    {participant.role !== "owner" && (
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${label} from shared thread`}
                        disabled={busy}
                        onClick={() => void sharedThread.removeParticipant(participant.userId)}
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                );
              })}
              {addableMembers.length > 0 && (
                <PopoverMenu
                  align="start"
                  label="Add teammate"
                  trigger={
                    <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-[11px] text-muted-foreground" disabled={busy}>
                      <UserPlus className="mr-1 size-3" aria-hidden="true" />
                      Add
                    </Button>
                  }
                >
                  {addableMembers.map((member) => (
                    <PopoverMenuItem
                      key={member.userId}
                      onSelect={() => void sharedThread.addParticipants([member.userId])}
                    >
                      {memberMentionLabel(member)}
                    </PopoverMenuItem>
                  ))}
                </PopoverMenu>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {link && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px] text-muted-foreground"
                  onClick={copyLink}
                >
                  {copied ? <Check className="mr-1 size-3" aria-hidden="true" /> : <Link2 className="mr-1 size-3" aria-hidden="true" />}
                  {copied ? "Copied" : "Copy link"}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                disabled={busy}
                onClick={() => void sharedThread.stopSharing()}
              >
                <X className="mr-1 size-3" aria-hidden="true" />
                Stop sharing
              </Button>
            </div>
          </div>

          {unfedMessages.length > 0 && (
            <div className="mt-2 space-y-1.5 border-t pt-2">
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {unfedMessages.map((msg) => (
                  <div key={msg.seq} className="rounded-md bg-background/80 px-2.5 py-1.5">
                    <span className="font-medium text-foreground">{msg.authorName}: </span>
                    <span className="whitespace-pre-wrap text-muted-foreground">{msg.body}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-muted-foreground">
                  Model paused for team discussion · mention a teammate to keep discussing, or send to Nora.
                </span>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 shrink-0 text-xs"
                  disabled={!canContinueWithNora || busy}
                  onClick={onContinueWithNora}
                >
                  Continue with Nora
                  <ArrowRight className="ml-1 size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
