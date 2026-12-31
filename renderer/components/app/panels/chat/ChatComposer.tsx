import { ArrowUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeComposerInput } from "@/components/app/panels/conversations/NativeComposerInput";
import type { ChatComposerProps } from "@/components/app/types/chatPanels.types";
import { rememberPrompt } from "@/components/app/logic/composer-prompts/promptHistory";
import { useComposerVoiceInput } from "@/components/app/hooks/useComposerVoiceInput";
import { VoiceInputButton } from "@/components/app/panels/conversations/VoiceInputButton";

/** A messaging-app composer: just the message, voice input, Send (or Stop) and, for a direct chat, where it works. */
export function ChatComposer({ inputRef, value, placeholder, disabled, canSend, stop, pending, sendLabel, mentions, tagSource, footer, onChange, onSubmit }: ChatComposerProps) {
  const voice = useComposerVoiceInput({ value, disabled, inputRef, onChange });
  const send = (): void => {
    if (!canSend) return;
    rememberPrompt(value);
    onSubmit();
  };
  return <form className="min-w-0 rounded-2xl border bg-card px-3 py-2 shadow-sm focus-within:ring-1 focus-within:ring-ring/30"
    onSubmit={(event) => { event.preventDefault(); send(); }}>
    <NativeComposerInput layout="chat" inputRef={inputRef} value={value} disabled={disabled} placeholder={placeholder} suggestion={null}
      onChange={onChange} onSubmit={send} mentions={mentions} tagSource={tagSource} />
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {footer && <div className="min-w-0 flex-1 basis-28">{footer}</div>}
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
        <VoiceInputButton voice={voice} />
        {stop && <Button type="button" size="icon" className="size-8 shrink-0 rounded-full" disabled={stop.disabled} aria-label={stop.label} onClick={stop.onStop}>
            <Square className="size-3 fill-current" aria-hidden="true" /></Button>}
        {pending && <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 rounded-full" disabled={pending.busy} aria-label="Discard saved message" onClick={pending.onDiscard}>Discard</Button>}
        {(!stop || canSend) && <Button type="submit" size={pending ? "sm" : "icon"} className={pending ? "h-8 shrink-0 rounded-full" : "size-8 shrink-0 rounded-full"} disabled={!canSend} aria-label={sendLabel}>
            {pending ? sendLabel : <ArrowUp className="size-4" aria-hidden="true" />}</Button>}
      </div>
    </div>
    {voice.error && <p role="alert" className="mt-1 px-2 text-xs text-destructive">{voice.error}</p>}
  </form>;
}
