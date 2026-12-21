import type { FlowBox, FlowConnectorGeometry, FlowPoint } from "@/components/app/types/workflowFlow.types";

export const NODE_WIDTH = 164;
export const NODE_HEIGHT = 106;
export const NODE_GAP = 52;
/** Alternating heights give the connectors room to curve, like a node editor. */
const NODE_TOPS = [110, 54, 110, 54, 110] as const;
export const CANVAS_HEIGHT = 222;
export const CANVAS_WIDTH = NODE_TOPS.length * NODE_WIDTH + (NODE_TOPS.length - 1) * NODE_GAP;
/** How far above a node the rework loop rises. */
const LOOP_RISE = 64;

export function flowBoxes(): FlowBox[] {
  return NODE_TOPS.map((y, index) => ({ x: index * (NODE_WIDTH + NODE_GAP), y, width: NODE_WIDTH, height: NODE_HEIGHT }));
}

export const rightPort = (box: FlowBox): FlowPoint => ({ x: box.x + box.width, y: box.y + box.height / 2 });
export const leftPort = (box: FlowBox): FlowPoint => ({ x: box.x, y: box.y + box.height / 2 });
export const topPort = (box: FlowBox): FlowPoint => ({ x: box.x + box.width / 2, y: box.y });

const round = (value: number) => Math.round(value * 10) / 10;

/** A smooth S-curve from one node's right port to the next node's left port. */
export function connectorPath(from: FlowBox, to: FlowBox): string {
  const a = rightPort(from);
  const b = leftPort(to);
  const pull = (b.x - a.x) * 0.55;
  return `M ${round(a.x)} ${round(a.y)} C ${round(a.x + pull)} ${round(a.y)}, ${round(b.x - pull)} ${round(b.y)}, ${round(b.x)} ${round(b.y)}`;
}

/** The arc that carries rejected work from a later node back up to an earlier one. */
export function loopPath(from: FlowBox, to: FlowBox): string {
  const a = topPort(from);
  const b = topPort(to);
  return `M ${round(a.x)} ${round(a.y)} C ${round(a.x)} ${round(a.y - LOOP_RISE)}, ${round(b.x)} ${round(b.y - LOOP_RISE)}, ${round(b.x)} ${round(b.y)}`;
}

/** The point halfway along the loop, where its label sits. */
export function loopMidpoint(from: FlowBox, to: FlowBox): FlowPoint {
  const a = topPort(from);
  const b = topPort(to);
  return { x: (a.x + b.x) / 2, y: (a.y + 3 * (a.y - LOOP_RISE) + 3 * (b.y - LOOP_RISE) + b.y) / 8 };
}

export function flowConnectors(boxes: readonly FlowBox[]): FlowConnectorGeometry[] {
  return boxes.slice(1).map((box, index) => ({ id: `connector-${index}`, path: connectorPath(boxes[index], box) }));
}
