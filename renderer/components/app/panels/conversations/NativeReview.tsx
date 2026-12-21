import { useExperience } from "@/components/app/hooks/useExperience";
import { memo } from "react";
import type { NativeReviewProps } from "@/components/app/types/nativePanels.types";
import { describeAttributionUnavailable } from "@/components/app/logic/turnAttribution";
import { TurnChangesCard } from "./TurnChangesCard";

export const NativeReview = memo(function NativeReview({ item, undo }: NativeReviewProps) {
  const { result } = item;
  if (useExperience() === "work" && (result.status === "unavailable" || result.scope === "workspace")) return null;
  if (result.status === "unavailable") return result.reason === "unsupported" ? null : <p className="text-sm text-muted-foreground">Review unavailable: {result.reason.replaceAll("-", " ")}.</p>;
  if (result.scope === "workspace") return <details className="rounded-lg border p-3 text-sm"><summary>Workspace changes — turn attribution unavailable</summary>
    <p className="my-2 text-muted-foreground">Nora couldn't isolate this turn's changes because {describeAttributionUnavailable(result.attributionUnavailable)}. This list can include changes made outside this turn.</p>
    <ul>{result.paths.map((path) => <li key={path}>{path}</li>)}</ul>{!result.paths.length && <p>No workspace changes observed.</p>}</details>;
  return <TurnChangesCard review={result} undo={undo ? { availability: undo.availability(item.id), state: item.undo, onUndo: (mode) => undo.undo(item.runId, mode) } : null} />;
});
