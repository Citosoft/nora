import type { BotAccess } from "@shared/types/bots/bots.types";
import type { BotCapabilitiesFieldsProps } from "@/components/app/types/botHome.types";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const ACCESS_OPTIONS: readonly { value: BotAccess; label: string; description: string }[] = [
  { value: "write", label: "Read & write", description: "Can edit files and run commands in direct chats and routines." },
  { value: "read", label: "Read-only", description: "Inspects code and data without editing workspace files." }
];

function parseToolList(raw: string): string[] | undefined {
  const unique = [...new Set(raw.split(/[,\s]+/).map((item) => item.trim()).filter(Boolean))];
  return unique.length ? unique : undefined;
}

export function BotCapabilitiesFields({ capabilities, disabled, onChange }: BotCapabilitiesFieldsProps) {
  const access = capabilities.defaultAccess ?? "write";
  const canManageRoutines = capabilities.canManageRoutines ?? true;
  const disallowedText = (capabilities.disallowedTools ?? []).join(", ");

  return <div className="space-y-4">
    <div>
      <h4 className="text-sm font-medium">Capabilities & boundaries</h4>
      <p className="mt-0.5 text-xs text-muted-foreground">Control default workspace access, routine self-management, and disabled built-in tools.</p>
    </div>

    <div className="grid gap-2.5 sm:grid-cols-2">
      {ACCESS_OPTIONS.map((option) => (
        <label key={option.value}
          className={cn("flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs transition-colors",
            access === option.value ? "border-primary bg-primary/5" : "hover:bg-muted/60")}>
          <input type="radio" name="bot-default-access" className="mt-0.5" disabled={disabled}
            checked={access === option.value}
            onChange={() => onChange({ ...capabilities, defaultAccess: option.value })} />
          <span>
            <span className="block font-medium text-foreground">{option.label}</span>
            <span className="mt-0.5 block text-muted-foreground">{option.description}</span>
          </span>
        </label>
      ))}
    </div>

    <label className="flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs hover:bg-muted/40">
      <input type="checkbox" className="mt-0.5" disabled={disabled} checked={canManageRoutines}
        onChange={(event) => onChange({ ...capabilities, canManageRoutines: event.target.checked })} />
      <span>
        <span className="block font-medium text-foreground">Allow self-managed routines</span>
        <span className="mt-0.5 block text-muted-foreground">Let this bot create, pause, and update its own scheduled routines when asked.</span>
      </span>
    </label>

    <label className="block space-y-1.5 text-xs">
      <span className="font-medium text-foreground">Disabled built-in tools (optional)</span>
      <Input
        value={disallowedText}
        disabled={disabled}
        placeholder="e.g. Bash, WebFetch"
        onChange={(event) => {
          const parsed = parseToolList(event.target.value);
          const next = { ...capabilities };
          if (parsed) next.disallowedTools = parsed;
          else delete next.disallowedTools;
          onChange(next);
        }}
      />
      <span className="block text-muted-foreground">Comma-separated tool names this bot cannot invoke. Nora memory and home tools stay available.</span>
    </label>
  </div>;
}
