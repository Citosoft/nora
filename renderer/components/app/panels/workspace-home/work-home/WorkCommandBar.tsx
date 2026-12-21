import { useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ArrowUp, Repeat2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HomeBotAvatar } from "@/components/app/shared/HomeBotAvatar";
import { botMention, readCommandBar } from "@/components/app/logic/work-home/commandBar";
import type { CommandBarContext, CommandBarIntent, CommandBarSuggestion } from "@/components/app/types/work-home/workHome.types";

interface WorkCommandBarProps {
  context: CommandBarContext;
  onAsk(text: string): void;
  onAskBot(botId: string, text: string): void;
  onRunAutomation(definitionId: string): void;
}

/** Ask Nora, `@` a bot, or `/` an automation. ⌘K opens the same options as a palette over the whole app. */
export function WorkCommandBar({ context, onAsk, onAskBot, onRunAutomation }: WorkCommandBarProps) {
  const listId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const state = useMemo(() => readCommandBar(text, context), [text, context]);
  const { suggestions, intent } = state;
  const highlighted = suggestions.length ? Math.min(active, suggestions.length - 1) : -1;
  const clear = (): void => { setText(""); setActive(0); };
  const run = (next: CommandBarIntent): void => {
    if (next.kind === "ask") onAsk(next.text);
    else if (next.kind === "bot") onAskBot(next.botId, next.text);
    else onRunAutomation(next.definitionId);
    clear();
  };
  const pick = (suggestion: CommandBarSuggestion): void => {
    if (suggestion.kind === "bot") { setText(botMention(suggestion.label)); setActive(0); input.current?.focus(); }
    else run({ kind: "automation", definitionId: suggestion.id });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (suggestions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      setActive((highlighted + (event.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
    } else if (event.key === "Escape" && text) { event.preventDefault(); clear(); }
    else if (event.key === "Tab" && highlighted >= 0 && !event.shiftKey) { event.preventDefault(); pick(suggestions[highlighted]); }
    else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (highlighted >= 0) pick(suggestions[highlighted]);
      else if (intent) run(intent);
    }
  };
  return <div className="relative">
    <form className="flex items-end gap-2 rounded-lg border bg-background p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring"
      onSubmit={(event) => { event.preventDefault(); if (intent) run(intent); }}>
      <textarea ref={input} value={text} rows={1} role="combobox" aria-expanded={suggestions.length > 0} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={highlighted >= 0 ? `${listId}-${highlighted}` : undefined} aria-label="Ask Nora, @ a bot, or / an automation"
        placeholder="Ask Nora anything, @ a bot, or / to run an automation  ⌘K" onChange={(event) => { setText(event.target.value); setActive(0); }} onKeyDown={onKeyDown}
        className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm [field-sizing:content] placeholder:text-muted-foreground focus-visible:outline-none" />
      <Button type="submit" disabled={!intent} className="h-9 shrink-0 gap-1.5" aria-label="Send">
        <ArrowUp className="size-4" aria-hidden="true" />Ask
      </Button>
    </form>
    {suggestions.length > 0 && <ul id={listId} role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border bg-popover p-1 shadow-md">
      {suggestions.map((suggestion, index) => <li key={`${suggestion.kind}:${suggestion.id}`} id={`${listId}-${index}`} role="option" aria-selected={index === highlighted}
        onMouseDown={(event) => { event.preventDefault(); pick(suggestion); }} onMouseEnter={() => setActive(index)}
        className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${index === highlighted ? "bg-accent" : ""}`}>
        {suggestion.kind === "bot" ? <HomeBotAvatar bot={suggestion.bot} /> : <Repeat2 className="size-4 text-muted-foreground" aria-hidden="true" />}
        <span className="truncate">{suggestion.label}</span>
        <span className="ml-auto text-xs text-muted-foreground">{suggestion.kind === "bot" ? "Ask this bot" : "Run automation"}</span>
      </li>)}
    </ul>}
  </div>;
}
