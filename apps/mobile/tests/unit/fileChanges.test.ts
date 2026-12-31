import { describe, expect, it } from "vitest";
import type { TimelineItemOf } from "@/types/conversationState.types";
import { diffRows, fileChangesOf, totalCounts } from "@/state/fileChanges";
import { at } from "../../../../tests/unit/shared/remote-access/client/fixtures/conversationFixtures";

const patch = ["diff --git a/src/a.ts b/src/a.ts", "--- a/src/a.ts", "+++ b/src/a.ts", "@@ -1,2 +1,3 @@", " same", "-old", "+new", "+more"].join("\n");
const item: TimelineItemOf<"changes"> = { id: "c", runId: "r", createdAt: at, kind: "changes", attribution: "turn", paths: ["src/a.ts", "logo.png"], patches: { "src/a.ts": patch } };

describe("file changes", () => {
  it("counts edited lines and explains files without a patch", () => {
    const changes = fileChangesOf(item);
    expect(changes[0]?.counts).toEqual({ additions: 2, deletions: 1 });
    expect(changes[1]).toMatchObject({ patch: null, note: expect.stringContaining("Nora Desktop") });
    expect(totalCounts(changes)).toEqual({ additions: 2, deletions: 1 });
    expect(totalCounts(changes.slice(1))).toBeNull();
  });

  it("lists hunks without Git's file headers and folds a collapsed file to its row", () => {
    const changes = fileChangesOf(item);
    const rows = diffRows(changes, new Set());
    expect(rows.flatMap((row) => row.kind === "line" ? [row.line.kind] : [])).toEqual(["metadata", "context", "deletion", "addition", "addition"]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
    expect(diffRows(changes, new Set(["src/a.ts", "logo.png"])).map((row) => row.kind)).toEqual(["file", "file"]);
  });
});
