import { useState } from "react";
import { Plus, Trash2, Wrench } from "lucide-react";
import { BOT_SKILL_CONTENT_MAX_CHARS } from "@shared/bots/home";
import { useBotHome } from "@/components/app/hooks/useBotHome";
import type { BotSkillsSectionProps } from "@/components/app/types/botHome.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const SKILL_STARTER = `---
name: Example Skill
description: When to use this skill and what outcome it delivers.
---

# Instructions

1. Step one.
2. Step two.
`;

export function BotSkillsSection({ botId, workspaceId, disabled = false }: BotSkillsSectionProps) {
  const home = useBotHome(botId, workspaceId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [skillId, setSkillId] = useState("");
  const [content, setContent] = useState("");

  const startNew = (): void => {
    setEditingId("__new__");
    setSkillId("");
    setContent(SKILL_STARTER);
  };

  const startEdit = (id: string, body: string): void => {
    setEditingId(id);
    setSkillId(id);
    setContent(body);
  };

  const cancel = (): void => {
    setEditingId(null);
    setSkillId("");
    setContent("");
  };

  const save = async (): Promise<void> => {
    const normalized = skillId.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    if (!normalized || !content.trim()) return;
    const ok = await home.saveSkill(normalized, content);
    if (ok) cancel();
  };

  const locked = disabled || home.busy;
  const skills = home.snapshot?.skills ?? [];

  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <div>
        <h4 className="text-sm font-medium">Bot skills</h4>
        <p className="text-xs text-muted-foreground">Owned <code>skills/&lt;id&gt;/SKILL.md</code> playbooks loaded on demand via <code>read_bot_skill</code>.</p>
      </div>
      {!editingId && <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-xs" disabled={locked} onClick={startNew}>
        <Plus className="size-3.5" aria-hidden="true" />Add skill
      </Button>}
    </div>

    {editingId ? (
      <div className="space-y-2 rounded-md border p-3">
        <label className="block space-y-1 text-xs">
          <span className="font-medium">Skill id (folder name)</span>
          <Input value={skillId} disabled={locked || editingId !== "__new__"} placeholder="release-checklist"
            onChange={(event) => setSkillId(event.target.value)} />
        </label>
        <label className="block space-y-1 text-xs">
          <span className="font-medium">SKILL.md</span>
          <Textarea value={content} maxLength={BOT_SKILL_CONTENT_MAX_CHARS} disabled={locked} rows={10} className="min-h-[180px] resize-y font-mono text-xs leading-relaxed"
            onChange={(event) => setContent(event.target.value)} />
        </label>
        <div className="flex justify-end gap-1.5">
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2.5 text-xs" disabled={locked} onClick={cancel}>Cancel</Button>
          <Button type="button" size="sm" className="h-7 px-3 text-xs" disabled={locked || !skillId.trim() || !content.trim()} onClick={() => void save()}>
            Save skill
          </Button>
        </div>
      </div>
    ) : skills.length ? (
      <div className="space-y-1.5">
        {skills.map((skill) => (
          <div key={skill.id} className="flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <Wrench className="size-3 text-muted-foreground" aria-hidden="true" />
                <span className="font-medium">{skill.name}</span>
                <code className="text-[11px] text-muted-foreground">{skill.id}</code>
                {skill.location === "shared" && <span className="rounded bg-muted px-1 py-0.5 text-[10px]">Shared</span>}
              </div>
              {skill.description && <p className="mt-0.5 line-clamp-2 text-muted-foreground">{skill.description}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs" disabled={locked}
                onClick={() => startEdit(skill.id, skill.content)}>Edit</Button>
              <Button type="button" variant="ghost" size="icon" className="size-6 text-destructive hover:text-destructive" aria-label={`Delete ${skill.name}`} disabled={locked}
                onClick={() => void home.deleteSkill(skill.id)}>
                <Trash2 className="size-3" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    ) : (
      <p className="text-xs text-muted-foreground">No bot-specific skills installed yet.</p>
    )}

    {home.error && <p role="alert" className="text-xs text-destructive">{home.error}</p>}
  </div>;
}
