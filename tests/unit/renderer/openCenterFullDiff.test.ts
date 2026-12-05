import { openCenterChangeDiff, openCenterFullDiff } from "@/components/app/logic/openCenterFullDiff";
import type { CenterDiffOpenDeps } from "@/components/app/types/centerDiff.types";
import assert from "node:assert/strict";
import test from "node:test";

function recordingDeps(calls: string[]): CenterDiffOpenDeps {
  return {
    setTaskEditorState: () => calls.push("clear-task-editor"),
    setIsTaskBoardOpen: () => calls.push("close-task-board"),
    setIsCenterFullDiffExpanded: (next) => calls.push(`full-diff:${String(next)}`),
    setIsCenterDiffExpanded: (next) => calls.push(`diff:${String(next)}`),
    setActiveWorkspaceContentTab: (next) => calls.push(`content:${String(next)}`),
    revealFiles: () => calls.push("reveal-files")
  };
}

test("openCenterFullDiff shows every change in Files mode", () => {
  const calls: string[] = [];
  openCenterFullDiff(recordingDeps(calls));
  assert.deepEqual(calls, ["clear-task-editor", "close-task-board", "full-diff:true", "diff:true", "content:diff", "reveal-files"]);
});

test("openCenterChangeDiff shows the selected change's diff in Files mode", () => {
  const calls: string[] = [];
  openCenterChangeDiff(recordingDeps(calls));
  assert.deepEqual(calls, ["clear-task-editor", "close-task-board", "full-diff:false", "diff:true", "content:diff", "reveal-files"]);
});
