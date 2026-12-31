import type { ProviderCatalog } from "@shared/types/provider/catalog.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";

const automatic = /^(?:(?:agent|provider)[ -])?(?:default|auto|automatic)(?:\[\])?$/i;

/** Labels only. The provider still needs the exact selection ID, including brackets. */
export function modelName(id: string, kind?: string | null, name?: string): string {
  const label = name?.trim();
  if (label && !automatic.test(label)) return label;
  if (!automatic.test(id)) return id;
  if (!kind) return "Auto";
  const provider = kind.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  return `${provider} Auto`;
}

/** The name with its version, when a provider gives that only at the start of the description (Claude's "Opus" is "Opus 5.6 · …"). */
export function versionedModelName({ name, description }: { name: string; description?: string }): string {
  const lead = description?.split(" · ")[0].trim() ?? "";
  return lead.startsWith(`${name} `) && /^\d+(?:\.\d+)*$/.test(lead.slice(name.length + 1)) ? lead : name;
}

export function bindingModelName(binding: Pick<ThreadModelDefault, "kind" | "model">): string {
  return modelName(binding.model, binding.kind);
}

/** Resolve names once for all catalog consumers, including remote model pickers. */
export function withModelNames(catalog: ProviderCatalog): ProviderCatalog {
  return { ...catalog, models: catalog.models.map(model => ({ ...model, name: modelName(model.id, catalog.kind, model.name) })) };
}
