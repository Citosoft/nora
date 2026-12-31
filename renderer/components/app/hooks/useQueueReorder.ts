import { useState } from "react";
import type { DragEvent, KeyboardEvent } from "react";
import type { NativeQueueProps, QueueReorder, QueuedRunReorderProps } from "@/components/app/types/nativePanels.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { canMoveQueuedRun, orderQueue } from "@shared/conversations/queueOrder";

const QUEUE_DRAG_TYPE = "application/x-nora-queued-message";

/** Drag and arrow-key reordering for one thread's queue; the engine owns the order, so rows move once it confirms. */
export function useQueueReorder({ conversationId, runs, busy, execute, priorityRunId }: Pick<NativeQueueProps, "conversationId" | "runs" | "busy" | "execute" | "priorityRunId">): QueueReorder {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const ordered = orderQueue(runs, priorityRunId);
  const movable = ordered.filter((run) => canMoveQueuedRun(run, priorityRunId));
  const indexOf = (runId: string | null): number => movable.findIndex((run) => run.id === runId);
  const disabled = busy || moving;
  const endDrag = (): void => { setDraggedId(null); setOverId(null); };

  const move = async (runId: string, index: number): Promise<void> => {
    if (disabled || index < 0 || index >= movable.length || indexOf(runId) < 0 || index === indexOf(runId)) return;
    const position = ordered.findIndex((run) => run.id === movable[index].id) + 1;
    const beforeRunId = movable.filter((run) => run.id !== runId)[index]?.id ?? null;
    setMoving(true); setError(null);
    try {
      await execute({ kind: "move-queued", commandId: crypto.randomUUID(), conversationId, runId, beforeRunId });
      setAnnouncement(`Moved to position ${position} of ${ordered.length}`);
    } catch (cause) { setError(readIpcErrorMessage(cause, "The queue could not be reordered.")); }
    finally { setMoving(false); }
  };

  const reorderProps = (runId: string): QueuedRunReorderProps | undefined => {
    const index = indexOf(runId);
    if (index < 0 || movable.length < 2) return undefined;
    const from = indexOf(draggedId);
    return {
      disabled,
      dragging: draggedId === runId,
      dropEdge: overId !== runId || from < 0 || from === index ? null : from < index ? "after" : "before",
      handle: {
        draggable: !disabled,
        onDragStart: (event: DragEvent<HTMLElement>) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData(QUEUE_DRAG_TYPE, runId);
          const row = event.currentTarget.closest("li");
          if (row) event.dataTransfer.setDragImage(row, 12, 12);
          setDraggedId(runId);
        },
        onDragEnd: endDrag,
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          void move(runId, index + (event.key === "ArrowUp" ? -1 : 1));
        }
      },
      row: {
        onDragOver: (event: DragEvent<HTMLElement>) => {
          if (from < 0) return;
          event.preventDefault(); event.stopPropagation();
          event.dataTransfer.dropEffect = "move";
          if (overId !== runId) setOverId(runId);
        },
        onDrop: (event: DragEvent<HTMLElement>) => {
          if (!draggedId || from < 0) return;
          event.preventDefault(); event.stopPropagation();
          endDrag();
          void move(draggedId, index);
        }
      }
    };
  };
  return { ordered, reorderProps, error, announcement };
}
