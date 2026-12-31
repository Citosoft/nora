import { defaultProviderBinding } from "@main/execution/defaultBinding";
import type { NoraBindingInput } from "@main/types/bots/chats.types";
import { noraChatModel, noraChatPermission } from "@shared/bots/noraChat";
import { sameProviderInstance } from "@shared/conversations/modelDefaults";
import { sameModel } from "@shared/personalization/favoriteModels";
import type { ProviderBinding, WorkspaceRef } from "@shared/types/conversation/contracts.types";

/** Only explicit Nora choices can change an existing task. Inherited model defaults apply at creation. */
export async function resolveNoraBinding(input: NoraBindingInput, workspace: WorkspaceRef, previous?: ProviderBinding): Promise<ProviderBinding> {
  const { settings } = input;
  const selected = settings.noraChatModel;
  const changeModel = previous && selected && !sameModel(previous, selected);
  if (previous && !changeModel && !noraChatPermission(settings, previous)) return previous;

  const preferred = previous && !changeModel ? previous : noraChatModel(settings);
  const result = await defaultProviderBinding({ ...input, preferred }, workspace);
  if (!result.ok) throw new Error(`Nora's chat model is unavailable: ${result.message}`);
  const { binding, catalog } = result;
  if (previous && preferred && !sameModel(binding, preferred)) {
    throw new Error("Nora’s chat model changed or is unavailable. Check the model in Bots settings.");
  }
  const permission = noraChatPermission(settings, binding);
  const sameAccount = previous && sameProviderInstance(previous, binding);
  const policy = catalog.policies.find(entry => entry.id === permission?.policyId);
  const permissionPolicy = sameAccount && !permission ? previous.permissionPolicy : policy?.id ?? binding.permissionPolicy;
  return { ...(previous && !changeModel ? previous : binding), permissionPolicy };
}
