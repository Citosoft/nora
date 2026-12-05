import { useComputerUsePrompts } from "@/components/app/hooks/useComputerUsePrompts";
import type { ComputerUseAuthPromptStackProps } from "@/components/app/types/computerUsePrompts.types";
import { ComputerUseAuthCard } from "./ComputerUseAuthCard";

/** Per-window OS Computer Use authorization prompts waiting on the user, shown one at a time above the composer. */
export function ComputerUseAuthPromptStack({ conversationId }: ComputerUseAuthPromptStackProps) {
  const { prompts, answer } = useComputerUsePrompts(conversationId);
  const prompt = prompts[0];
  if (!prompt) return null;
  return (
    <div className="space-y-2" aria-label="Pending Computer Use window authorization requests">
      {prompts.length > 1 && (
        <p role="status" className="text-xs text-muted-foreground">
          {prompts.length} Computer Use window requests pending · Respond one at a time
        </p>
      )}
      <ComputerUseAuthCard key={prompt.id} prompt={prompt} onAnswer={answer} />
    </div>
  );
}
