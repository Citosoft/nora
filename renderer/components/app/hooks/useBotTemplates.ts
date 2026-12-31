import { useMemo } from "react";
import { templatesForRole } from "@shared/bots/templates";
import { effectiveRole, roleProfile } from "@shared/personalization/profiles";
import type { BotTemplateChoices } from "@/components/app/types/botTemplates.types";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";

/** Bot templates, those for the user's role in a workspace first. */
export function useBotTemplates(workspaceId: string | null): BotTemplateChoices {
  const { boot: { personalization } } = useNativeRuntimePorts();
  const role = workspaceId ? effectiveRole(personalization, workspaceId) : personalization.defaultRole;
  const templates = useMemo(() => templatesForRole(role), [role]);
  return { templates, templateRole: role && templates.suggested.length ? role.id === "custom" ? "your role" : roleProfile(role).label : null };
}
