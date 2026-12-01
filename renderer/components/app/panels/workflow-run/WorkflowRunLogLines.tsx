import { useEffect, useMemo, useRef, type ReactNode } from "react";
import type { ForgeWorkflowLogLineKind } from "@shared/appTypes";
import { parseAnsiSegments, stripAnsiText } from "@/components/app/logic/ansiText";
import { workflowLogLineMatches } from "@/components/app/logic/forgeWorkflowRunSteps";
import type { AnsiColor } from "@/components/app/types/ansiText.types";
import type { WorkflowLogHighlightProps, WorkflowRunLogLinesProps } from "@/components/app/types/forge-items/workflowRun.types";
import { cn } from "@/lib/utils";

const ANSI_COLOR_CLASSES: Readonly<Record<AnsiColor, string>> = {
  black: "text-muted-foreground",
  red: "text-rose-600 dark:text-rose-400",
  green: "text-emerald-600 dark:text-emerald-400",
  yellow: "text-amber-600 dark:text-amber-300",
  blue: "text-sky-600 dark:text-sky-400",
  magenta: "text-fuchsia-600 dark:text-fuchsia-400",
  cyan: "text-cyan-600 dark:text-cyan-400",
  white: "text-foreground"
};

const LINE_KIND_CLASSES: Readonly<Record<ForgeWorkflowLogLineKind, string>> = {
  output: "",
  command: "text-sky-700 dark:text-sky-300",
  group: "font-semibold text-foreground",
  error: "bg-rose-500/[0.08] text-rose-700 dark:text-rose-300",
  warning: "bg-amber-500/[0.08] text-amber-800 dark:text-amber-200",
  notice: "text-sky-700 dark:text-sky-300",
  debug: "text-muted-foreground"
};

const FOLLOW_THRESHOLD_PX = 24;

function HighlightedText({ text, query }: WorkflowLogHighlightProps) {
  const lower = text.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let found = lower.indexOf(query, cursor);
  while (found >= 0 && query) {
    if (found > cursor) parts.push(<span key={`t${cursor}`}>{text.slice(cursor, found)}</span>);
    parts.push(<mark key={`m${found}`} className="rounded-[2px] bg-amber-300/60 text-foreground dark:bg-amber-400/40">{text.slice(found, found + query.length)}</mark>);
    cursor = found + query.length;
    found = lower.indexOf(query, cursor);
  }
  if (cursor < text.length) parts.push(<span key={`t${cursor}`}>{text.slice(cursor)}</span>);
  return <>{parts}</>;
}

/** Monospace log slice with line numbers, terminal colours, and search filtering; sticks to the bottom while following. */
export function WorkflowRunLogLines({ lines, omittedLineCount, query, followTail }: WorkflowRunLogLinesProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(followTail);
  const normalizedQuery = query.trim().toLowerCase();

  const visible = useMemo(
    () => lines
      .map((line, index) => ({ line, number: omittedLineCount + index + 1 }))
      .filter(({ line }) => !normalizedQuery || workflowLogLineMatches(line, normalizedQuery)),
    [lines, omittedLineCount, normalizedQuery]
  );

  useEffect(() => {
    const element = scrollRef.current;
    if (element && pinnedRef.current) element.scrollTop = element.scrollHeight;
  }, [visible]);

  return (
    <div
      ref={scrollRef}
      onScroll={(event) => {
        const element = event.currentTarget;
        pinnedRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < FOLLOW_THRESHOLD_PX;
      }}
      className="max-h-[28rem] overflow-auto rounded-lg border border-border/60 bg-muted/25 py-2 font-mono text-[12px] leading-5"
    >
      {omittedLineCount > 0 && !normalizedQuery && (
        <p className="px-3 pb-1 text-[11px] text-muted-foreground">{omittedLineCount.toLocaleString()} earlier lines not shown · copy or open the full log on the provider</p>
      )}
      {visible.length === 0 ? (
        <p className="px-3 py-1 text-muted-foreground">{normalizedQuery ? "No matching lines." : "No output."}</p>
      ) : (
        <table className="w-full border-collapse">
          <tbody>
            {visible.map(({ line, number }) => (
              <tr key={number} className={cn("align-top", LINE_KIND_CLASSES[line.kind])}>
                <td className="w-12 select-none pl-3 pr-3 text-right tabular-nums text-muted-foreground/50">{number}</td>
                <td className="whitespace-pre-wrap break-all pr-4 text-foreground/90">
                  {normalizedQuery ? (
                    <HighlightedText text={stripAnsiText(line.text)} query={normalizedQuery} />
                  ) : (
                    parseAnsiSegments(line.text).map((segment, index) => (
                      <span
                        key={index}
                        className={cn(segment.color && ANSI_COLOR_CLASSES[segment.color], segment.bold && "font-semibold", segment.dim && "opacity-70")}
                      >
                        {segment.text}
                      </span>
                    ))
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
