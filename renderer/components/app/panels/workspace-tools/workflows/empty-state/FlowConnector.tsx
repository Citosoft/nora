import type { FlowConnectorGeometry } from "@/components/app/types/workflowFlow.types";

interface FlowConnectorProps {
  connector: FlowConnectorGeometry;
  /** A packet is travelling along the line right now. */
  carrying: boolean;
  /** The line has already been travelled in this pass. */
  traced: boolean;
}

/** A line between two steps: a faint track with moving dashes, a bright trace drawn as work passes, and the packet that carries it. */
export function FlowConnector({ connector, carrying, traced }: FlowConnectorProps) {
  return <g>
    <path d={connector.path} fill="none" strokeWidth={1.5} className="stroke-border" />
    <path d={connector.path} fill="none" strokeWidth={1.5} strokeDasharray="3 7" strokeLinecap="round" className="wf-march stroke-muted-foreground/50" />
    <path d={connector.path} fill="none" strokeWidth={2} strokeLinecap="round" pathLength={1} data-on={carrying || traced}
      className="wf-trace stroke-primary" style={{ filter: "drop-shadow(0 0 4px hsl(var(--primary) / 0.7))" }} />
    {carrying && <g>
      <circle r={9} className="fill-primary/25">
        <animateMotion path={connector.path} dur="900ms" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" />
      </circle>
      <circle r={3.5} className="fill-primary" style={{ filter: "drop-shadow(0 0 5px hsl(var(--primary)))" }}>
        <animateMotion path={connector.path} dur="900ms" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" />
      </circle>
    </g>}
  </g>;
}
