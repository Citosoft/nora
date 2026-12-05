import { useCallback, useEffect, useMemo, useState } from "react";
import { computerUseClient } from "@/components/app/clients/computerUseClient";
import type { ComputerUseBridge } from "@shared/ipc/types/computerUseGateway.types";
import type { ComputerUseAuthPrompt } from "@shared/types/computer-use/computerUse.types";
import type { AnswerComputerUsePrompt, ComputerUsePromptsState } from "@/components/app/types/computerUsePrompts.types";

const NONE: readonly ComputerUseAuthPrompt[] = [];

/**
 * Pending OS Computer Use per-window authorization prompts for a thread (and any child bots it asked).
 */
export function useComputerUsePrompts(
  conversationId: string | null,
  client: ComputerUseBridge = computerUseClient
): ComputerUsePromptsState {
  const [prompts, setPrompts] = useState<readonly ComputerUseAuthPrompt[]>(NONE);

  useEffect(() => {
    let active = true;
    const unsubscribe = client.onPromptsChanged((next) => {
      if (active) setPrompts(next);
    });
    client.getStatus().then(
      (reply) => {
        if (active && reply.ok) setPrompts(reply.status.pendingPrompts);
      },
      (error: unknown) => {
        console.error("Computer Use authorization prompts could not be loaded", error);
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [client]);

  const answer = useCallback<AnswerComputerUsePrompt>(async (input) => {
    const reply = await client.answerPrompt(input);
    if (!reply.ok) {
      throw new Error(reply.message);
    }
    setPrompts(reply.status.pendingPrompts);
  }, [client]);

  const own = useMemo(
    () => (conversationId ? prompts.filter((prompt) => prompt.conversationIds.includes(conversationId)) : NONE),
    [conversationId, prompts]
  );

  return useMemo(() => ({ prompts: own, answer }), [own, answer]);
}
