import assert from "node:assert/strict";
import test from "node:test";
import { buildTaskImportPrompt } from "@/components/app/logic/tasks/taskImportPrompt";
import { formatTaskImportInterval } from "@shared/tasks/importSources";

test("buildTaskImportPrompt includes connector ids, guides direct-MCP discovery, and formats interval cadence", () => {
  const prompt = buildTaskImportPrompt({
    workspaceName: "nora-oss",
    connectors: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Linear" },
      { id: "22222222-2222-4222-8222-222222222222", name: "Notion" }
    ],
    instructions: "",
    schedulePreset: "ask"
  });

  assert.match(prompt, /nora-oss/);
  assert.match(prompt, /Linear \(connector_id: 11111111-1111-4111-8111-111111111111\)/);
  assert.match(prompt, /Notion \(connector_id: 22222222-2222-4222-8222-222222222222\)/);
  assert.match(prompt, /list_connector_tools/);
  assert.match(prompt, /clarifying questions/);
  assert.match(prompt, /save_task_import_source/);

  const scheduled = buildTaskImportPrompt({
    workspaceName: "nora-oss",
    connectors: [{ id: "11111111-1111-4111-8111-111111111111", name: "Linear" }],
    instructions: "My assigned issues in the Core team",
    schedulePreset: "60m"
  });

  assert.match(scheduled, /My assigned issues in the Core team/);
  assert.match(scheduled, /interval_minutes: 60/);
  assert.match(scheduled, /direct-MCP integration/);
});

test("formatTaskImportInterval formats manual, minute, hourly, and daily intervals cleanly", () => {
  assert.equal(formatTaskImportInterval(null), "Manual sync");
  assert.equal(formatTaskImportInterval(15), "Every 15m");
  assert.equal(formatTaskImportInterval(60), "Every hour");
  assert.equal(formatTaskImportInterval(360), "Every 6h");
  assert.equal(formatTaskImportInterval(1440), "Daily");
});
