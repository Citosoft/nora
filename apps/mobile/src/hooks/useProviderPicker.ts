import { useState } from "react";
import { providerBindingProblem } from "@shared/conversations/providerBinding";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ProviderPickerChoice } from "@/types/providerPicker.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useProviderOptions } from "./useProviderOptions";

/** The agent, model and permissions for the next message, and why it cannot be sent with them. */
export function useProviderPicker(session: RuntimeSession | null, projectId: string | null, enabled: boolean, initial: ProviderBinding | null = null) {
  const options = useProviderOptions(enabled ? session : null, projectId);
  const [choice, setChoice] = useState<ProviderPickerChoice | null>(null);
  const value = choice?.projectId === projectId ? choice.binding : initial ?? options.defaultBinding;
  const catalog = options.providers.find((entry) => entry.catalog.kind === value?.kind && entry.catalog.instanceId === value?.instanceId)?.catalog;
  const problem = !enabled ? null : options.problem
    ?? (!value || !catalog ? options.missing : providerBindingProblem(value, catalog));
  return { providers: options.providers, value, problem, refresh: options.refresh,
    onChange: (binding: ProviderBinding) => setChoice({ projectId, binding }) };
}
