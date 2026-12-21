import { appWidgetPanels, appWidgetUi } from "@shared/apps/widgetSpec";
import type { AppUiSpec } from "@shared/types/apps/apps.types";
import assert from "node:assert/strict";
import test from "node:test";

const ui = (): AppUiSpec => ({ root: "root", state: { search: "" }, elements: {
  root: { type: "Stack", props: {}, children: ["heading", "grid"] },
  heading: { type: "Heading", props: { text: "Dashboard" }, children: [] },
  grid: { type: "Grid", props: { columns: 2 }, children: ["deals", "untitled", "repeated"] },
  deals: { type: "Card", props: { title: " Open deals " }, children: ["table"] },
  table: { type: "Table", props: {}, children: [] },
  untitled: { type: "Card", props: {}, children: [] },
  repeated: { type: "Card", props: { title: "Per rep" }, children: [], repeat: { statePath: "/reps", key: "id" } }
} });

test("appWidgetPanels lists the movable cards by id with a readable title", () => {
  assert.deepEqual(appWidgetPanels(ui()), [{ id: "deals", title: "Open deals" }, { id: "untitled", title: "Untitled panel" }, { id: "repeated", title: "Per rep" }]);
});

test("appWidgetUi keeps the panel and what is under it, and the rest of the spec's shape", () => {
  const source = ui();
  const widget = appWidgetUi(source, "deals");
  assert.ok(widget);
  assert.equal(widget.root, "deals");
  assert.deepEqual(Object.keys(widget.elements).sort(), ["deals", "table"]);
  assert.equal(widget.state, source.state);
  assert.equal(widget.elements.deals, source.elements.deals);
  assert.deepEqual(Object.keys(source.elements).length, 7, "the input is not changed");
});

test("appWidgetUi keeps a repeated card repeating, and refuses panels that are gone or not cards in a grid or stack", () => {
  const source = ui();
  assert.deepEqual(appWidgetUi(source, "repeated")?.elements.repeated.repeat, { statePath: "/reps", key: "id" });
  assert.equal(appWidgetUi(source, "missing"), null);
  assert.equal(appWidgetUi(source, "heading"), null);
  assert.equal(appWidgetUi(source, "root"), null);
});
