import { useFitScale } from "@/components/app/hooks/useFitScale";
import type { AgentBrowserViewportProps } from "@/components/app/types/agentBrowser.types";

/**
 * Lays the agent's page out at its full viewport and only scales the picture to fit the space available. Resizing the
 * `<webview>` itself would change what the agent sees: its layout, screenshots and click coordinates.
 */
export function AgentBrowserViewport({ session, webviewRef, interactive, children }: AgentBrowserViewportProps) {
  const { width, height } = session.viewport;
  const { ref, scale } = useFitScale(width, height);

  return (
    <div ref={ref} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-900">
      <div className="relative shrink-0 overflow-hidden bg-white" style={{ width: width * scale, height: height * scale }}>
        <webview
          key={session.agentTabId}
          ref={(node) => {
            webviewRef.current = node;
          }}
          src={session.initialUrl}
          partition="persist:nora-browser"
          className={`absolute top-0 left-0 origin-top-left border-0 bg-white ${interactive ? "pointer-events-auto" : "pointer-events-none"}`}
          style={{ width, height, transform: `scale(${scale})` }}
        />
      </div>
      {children}
    </div>
  );
}
