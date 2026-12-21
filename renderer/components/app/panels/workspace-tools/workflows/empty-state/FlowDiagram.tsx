import { useMemo } from "react";
import { Undo2 } from "lucide-react";
import { useFitScale } from "@/components/app/hooks/useFitScale";
import { useFlowStep } from "@/components/app/hooks/useFlowStep";
import { CANVAS_HEIGHT, CANVAS_WIDTH, flowBoxes, flowConnectors, leftPort, loopMidpoint, loopPath, rightPort, topPort } from "@/components/app/logic/workflow-flow/geometry";
import { APPROVAL_INDEX, EXAMPLE_NODES, REWORK, STEP_DURATIONS_MS } from "@/components/app/logic/workflow-flow/nodes";
import type { FlowNodeState } from "@/components/app/types/workflowFlow.types";
import { ApprovalToast } from "./ApprovalToast";
import { FlowConnector } from "./FlowConnector";
import { FlowNode } from "./FlowNode";

const nodeState = (index: number, step: number): FlowNodeState => index < step ? "done" : index === step ? "active" : "idle";

/**
 * An animated example of a workflow: a trigger, two agents, a person's approval and an action. Work travels along the
 * lines one step at a time, then the whole flow resets. It is decorative, so assistive technology gets one description.
 */
export function FlowDiagram() {
  const step = useFlowStep(STEP_DURATIONS_MS);
  const { ref, scale } = useFitScale(CANVAS_WIDTH);
  const boxes = useMemo(flowBoxes, []);
  const connectors = useMemo(() => flowConnectors(boxes), [boxes]);
  const loop = useMemo(() => ({ path: loopPath(boxes[REWORK.from], boxes[REWORK.to]), label: loopMidpoint(boxes[REWORK.from], boxes[REWORK.to]), end: topPort(boxes[REWORK.to]) }), [boxes]);
  return <div ref={ref} className="w-full" style={{ height: CANVAS_HEIGHT * scale }} role="img"
    aria-label="Example workflow: every weekday a trigger starts an agent that drafts a report, a second agent checks it, you approve it, and it is sent to the team.">
    <div aria-hidden="true" className="relative origin-top-left" style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT, transform: `scale(${scale})` }}>
      {EXAMPLE_NODES.map((spec, index) => <FlowNode key={spec.id} spec={spec} box={boxes[index]} state={nodeState(index, step)} />)}
      <svg className="pointer-events-none absolute inset-0 overflow-visible" width={CANVAS_WIDTH} height={CANVAS_HEIGHT} viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}>
        <path d={loop.path} fill="none" strokeWidth={1.25} strokeDasharray="4 6" strokeLinecap="round" className="wf-march-reverse stroke-muted-foreground/60" />
        <path d={`M ${loop.end.x - 4} ${loop.end.y - 7} L ${loop.end.x} ${loop.end.y - 1} L ${loop.end.x + 4} ${loop.end.y - 7}`} fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="stroke-muted-foreground/80" />
        {connectors.map((connector, index) => <FlowConnector key={connector.id} connector={connector} carrying={step === index + 1} traced={step > index + 1} />)}
        {boxes.map((box, index) => <g key={index} className="fill-background stroke-border" strokeWidth={1.5}>
          {index > 0 && <circle cx={leftPort(box).x} cy={leftPort(box).y} r={3.5} />}
          {index < boxes.length - 1 && <circle cx={rightPort(box).x} cy={rightPort(box).y} r={3.5} />}
        </g>)}
      </svg>
      <span style={{ left: loop.label.x, top: loop.label.y }} className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[10px] text-muted-foreground">
        <Undo2 className="size-2.5" />Sent back if it isn&apos;t right</span>
      {step === APPROVAL_INDEX && <ApprovalToast key={step} box={boxes[APPROVAL_INDEX]} />}
    </div>
  </div>;
}
