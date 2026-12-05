import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Maximize2, Minimize2, PauseCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computerUseClient } from "@/components/app/clients/computerUseClient";
import type {
  BrowserAutomationActivityEvent,
  BrowserPausePrompt
} from "@shared/ipc/types/computerUseGateway.types";

export interface AgentBrowserPeekCardProps {
  onExpand: (projectId: string | null, url: string) => void;
}

interface FloatingAgentWebview {
  agentTabId: string;
  projectId: string | null;
  initialUrl: string;
}

type WebviewWithId = HTMLWebViewElement & {
  getWebContentsId?: () => number;
};

/**
 * Floating live `<webview>` hosted directly in the workspace so agents never yank the user out of their thread.
 * Toggling between corner peek and full-size expanded view changes only CSS layout (never unmounting the `<webview>`),
 * giving 60fps native rendering and full direct user interaction when expanded or paused via `browser_pause_for_user`.
 */
export function AgentBrowserPeekCard({ onExpand }: AgentBrowserPeekCardProps) {
  const [session, setSession] = useState<FloatingAgentWebview | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [activity, setActivity] = useState<BrowserAutomationActivityEvent | null>(null);
  const [pausePrompt, setPausePrompt] = useState<BrowserPausePrompt | null>(null);
  const [settlingPause, setSettlingPause] = useState(false);
  const webviewRef = useRef<HTMLWebViewElement | null>(null);

  useEffect(() => {
    const unsubOpen = computerUseClient.onOpenBrowserTab(({ projectId, url, agentTabId }) => {
      setSession({ agentTabId, projectId, initialUrl: url });
      setHidden(false);
    });
    const unsubClose = computerUseClient.onCloseBrowserTab(({ agentTabId }) => {
      setSession((current) => (current?.agentTabId === agentTabId ? null : current));
      setExpanded(false);
      setActivity(null);
    });
    const unsubActivity = computerUseClient.onBrowserActivity((event) => {
      setActivity((current) => {
        if (!event.active) {
          return current?.pageId === event.pageId ? { ...current, active: false, action: "" } : current;
        }
        return event;
      });
    });
    const unsubPause = computerUseClient.onBrowserPauseChanged((prompts) => {
      // Only mode="control" expands the interactive browser; mode="input" renders an in-thread input card.
      const next = prompts.find((prompt) => prompt.mode === "control") ?? null;
      setPausePrompt(next);
      setSettlingPause(false);
      if (next) {
        setHidden(false);
        setExpanded(true);
      }
    });
    return () => {
      unsubOpen();
      unsubClose();
      unsubActivity();
      unsubPause();
    };
  }, []);

  if (!session) return null;

  let currentWebContentsId: number | null = null;
  try {
    currentWebContentsId = (webviewRef.current as WebviewWithId | null)?.getWebContentsId?.() ?? null;
  } catch {
    currentWebContentsId = null;
  }

  const matchesActivity = activity && (currentWebContentsId === null || activity.webContentsId === currentWebContentsId);
  const isLive = Boolean(matchesActivity && activity?.active);
  const currentUrl = (matchesActivity ? activity?.url : undefined) ?? session.initialUrl;
  const currentTitle = (matchesActivity ? activity?.title : undefined) ?? currentUrl;
  const canOpenInBrowserTab = currentUrl.startsWith("http://") || currentUrl.startsWith("https://");

  const handleResume = async (): Promise<void> => {
    if (!pausePrompt) return;
    setSettlingPause(true);
    await computerUseClient.resumeBrowserPause(pausePrompt.id);
  };

  const handleCancelPause = async (): Promise<void> => {
    if (!pausePrompt) return;
    setSettlingPause(true);
    await computerUseClient.cancelBrowserPause(pausePrompt.id);
  };

  return (
    <>
      {expanded && !hidden && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm"
          onClick={() => {
            if (!pausePrompt) setExpanded(false);
          }}
        />
      )}

      {/* Keep the <webview> at a stable tree position so expanding/minimizing or hiding never reloads the page. */}
      <aside
        aria-label="Agent browser live view"
        className={
          hidden
            ? "pointer-events-none fixed right-5 bottom-5 z-40 h-px w-px overflow-hidden opacity-0"
            : expanded
              ? "fixed inset-6 z-50 flex flex-col overflow-hidden rounded-2xl border-2 border-sky-500 bg-slate-950 text-white shadow-2xl shadow-sky-500/35"
              : "fixed right-5 bottom-5 z-40 flex h-[270px] w-[360px] flex-col overflow-hidden rounded-xl border-2 border-sky-500 bg-slate-950/95 text-white shadow-2xl shadow-sky-500/30 backdrop-blur-md"
        }
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-500/35 bg-sky-500/15 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex size-2.5 shrink-0">
              {(isLive || pausePrompt) && (
                <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-85 ${pausePrompt ? "bg-amber-400" : "bg-sky-400"}`} />
              )}
              <span className={`relative inline-flex size-2.5 rounded-full ${pausePrompt ? "bg-amber-400" : isLive ? "bg-sky-400" : "bg-slate-400"}`} />
            </span>
            <span className={`truncate text-xs font-semibold ${pausePrompt ? "text-amber-300" : "text-sky-300"}`}>
              {pausePrompt ? "Waiting for you" : isLive ? "Agent controlling browser" : "Agent browser"}
            </span>
            {isLive && activity?.action && !pausePrompt && (
              <span className="truncate text-xs text-slate-200">· {activity.action}</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {expanded && canOpenInBrowserTab && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs text-slate-200 hover:bg-sky-500/20 hover:text-white"
                onClick={() => {
                  onExpand(session.projectId, currentUrl);
                  setExpanded(false);
                }}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Open tab
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 text-slate-200 hover:bg-sky-500/25 hover:text-white"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={expanded ? "Minimize browser view" : "Expand browser view"}
              title={expanded ? "Minimize to corner" : "Expand to full view"}
            >
              {expanded ? <Minimize2 className="size-3.5" aria-hidden="true" /> : <Maximize2 className="size-3.5" aria-hidden="true" />}
            </Button>
            {!pausePrompt && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6 text-slate-300 hover:bg-white/10 hover:text-white"
                onClick={() => {
                  setExpanded(false);
                  setHidden(true);
                }}
                aria-label="Hide floating browser"
                title="Hide (agent keeps running)"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        {pausePrompt && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-amber-100">
              <PauseCircle className="size-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="truncate font-medium">{pausePrompt.reason}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-amber-100 hover:bg-white/10"
                disabled={settlingPause}
                onClick={() => void handleCancelPause()}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 border-emerald-400/70 !bg-emerald-600 text-xs font-semibold !text-white shadow-sm hover:!bg-emerald-500"
                disabled={settlingPause}
                onClick={() => void handleResume()}
              >
                <Check className="size-3.5" aria-hidden="true" />
                Resume agent
              </Button>
            </div>
          </div>
        )}

        <div className="relative min-h-0 flex-1 bg-white">
          <webview
            key={session.agentTabId}
            ref={(node) => {
              webviewRef.current = node;
            }}
            src={session.initialUrl}
            partition="persist:nora-browser"
            className={`h-full w-full border-0 bg-white ${expanded ? "pointer-events-auto" : "pointer-events-none"}`}
          />
          {isLive && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 ring-4 ring-inset ring-sky-500 shadow-[inset_0_0_0_4px_#0ea5e9,inset_0_0_32px_rgba(14,165,233,0.45)]"
            />
          )}
          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand agent browser to full view"
              className="group absolute inset-0 z-20 flex items-end justify-end bg-transparent p-2 transition-colors hover:bg-slate-950/20 focus:outline-none"
            >
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/90 px-2 py-1 text-[11px] font-semibold text-sky-300 opacity-0 shadow-lg ring-1 ring-sky-400/60 transition-opacity group-hover:opacity-100">
                <Maximize2 className="size-3" aria-hidden="true" />
                Expand &amp; interact
              </span>
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-slate-950 px-3 py-1.5 text-[11px] text-slate-400">
          <span className="truncate" title={currentUrl}>
            {currentTitle && currentTitle !== currentUrl ? `${currentTitle} · ` : ""}{currentUrl}
          </span>
        </div>
      </aside>

      {hidden && (
        <Button
          type="button"
          size="sm"
          onClick={() => setHidden(false)}
          className="fixed right-5 bottom-5 z-40 gap-2 rounded-full border border-sky-400 bg-slate-950/95 text-xs font-semibold text-sky-300 shadow-xl hover:bg-slate-900"
        >
          <span className="size-2 rounded-full bg-sky-400" />
          Show agent browser
        </Button>
      )}
    </>
  );
}
