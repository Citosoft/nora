import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { effectiveRole, roleProfile, roleSelectionLabel } from "@shared/personalization/profiles";
import { Button } from "@/components/ui/button";

/** The role's starter prompts as chips; each starts a thread with its prompt. Nothing shows until a role is chosen. */
export function WorkspaceHomeStarters({ onStart }: { onStart(text: string): void }) {
  const { state: { boot, layout } } = useThreadCenterPorts();
  const role = layout.focusedWorkspaceId ? effectiveRole(boot.personalization, layout.focusedWorkspaceId) : boot.personalization.defaultRole;
  if (!role) return null;
  return <section className="space-y-2" aria-label="Suggested tasks">
    <p className="text-xs font-medium text-muted-foreground">Get started · {roleSelectionLabel(role)}</p>
    <div className="flex flex-wrap gap-2">
      {roleProfile(role).starters.map(({ label, prompt }) => <Button type="button" key={label} variant="outline" size="sm"
        className="rounded-full font-normal" tooltip={prompt} onClick={() => onStart(prompt)}>{label}</Button>)}
    </div>
  </section>;
}
