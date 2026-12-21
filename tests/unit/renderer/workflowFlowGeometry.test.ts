import { CANVAS_HEIGHT, CANVAS_WIDTH, connectorPath, flowBoxes, flowConnectors, leftPort, loopMidpoint, loopPath, rightPort, topPort } from "@/components/app/logic/workflow-flow/geometry";
import { APPROVAL_INDEX, EXAMPLE_NODES, REWORK, STEP_DURATIONS_MS } from "@/components/app/logic/workflow-flow/nodes";
import assert from "node:assert/strict";
import test from "node:test";

test("boxes sit inside the canvas and never overlap", () => {
  const boxes = flowBoxes();
  assert.equal(boxes.length, EXAMPLE_NODES.length);
  for (const [index, box] of boxes.entries()) {
    assert.ok(box.x >= 0 && box.x + box.width <= CANVAS_WIDTH, `box ${index} horizontally`);
    assert.ok(box.y >= 0 && box.y + box.height <= CANVAS_HEIGHT, `box ${index} vertically`);
    if (index > 0) assert.ok(box.x > boxes[index - 1].x + boxes[index - 1].width, `box ${index} clears the previous one`);
  }
});

test("each connector runs from one node's right port to the next node's left port", () => {
  const boxes = flowBoxes();
  const connectors = flowConnectors(boxes);
  assert.equal(connectors.length, boxes.length - 1);
  for (const [index, connector] of connectors.entries()) {
    const start = rightPort(boxes[index]);
    const end = leftPort(boxes[index + 1]);
    assert.ok(connector.path.startsWith(`M ${start.x} ${start.y} `), connector.id);
    assert.ok(connector.path.endsWith(` ${end.x} ${end.y}`), connector.id);
    assert.equal(connector.path, connectorPath(boxes[index], boxes[index + 1]));
  }
});

test("the rework loop leaves the reviewer, returns to the earlier step and stays on the canvas", () => {
  const boxes = flowBoxes();
  const from = boxes[REWORK.from];
  const to = boxes[REWORK.to];
  assert.ok(REWORK.to < REWORK.from);
  const start = topPort(from);
  const end = topPort(to);
  assert.ok(loopPath(from, to).startsWith(`M ${start.x} ${start.y} `));
  assert.ok(loopPath(from, to).endsWith(` ${end.x} ${end.y}`));
  const middle = loopMidpoint(from, to);
  assert.ok(middle.y >= 0 && middle.y < Math.min(start.y, end.y), "the label sits above both nodes, inside the canvas");
});

test("the example has one step that waits for a person and a pause after the last step", () => {
  assert.equal(EXAMPLE_NODES[APPROVAL_INDEX].kind, "approval");
  assert.equal(EXAMPLE_NODES.filter((node) => node.kind === "approval").length, 1);
  assert.equal(STEP_DURATIONS_MS.length, EXAMPLE_NODES.length + 1);
  assert.ok(STEP_DURATIONS_MS.every((ms) => ms >= 900), "each step outlasts the packet that travels into it");
});
