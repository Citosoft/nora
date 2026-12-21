import { modelName } from "@shared/providers/modelName";
import { useId } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from "lucide-react";
import type { WorkflowStageEditorProps } from "@/components/app/types/workflowSurface.types";
import { useActiveOrgMembers } from "@/components/app/hooks/useActiveOrgMembers";
import { memberDisplayName, roleLabel } from "@/components/app/logic/organizations/orgSelection";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Field } from "@/components/app/shared/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { LoopRoleKind } from "@shared/appTypes";
import { loopReworkError } from "@shared/loopStages";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { matchProviderInstance } from "@shared/providers/providerInstances";
import {
  buildWorkflowAgentSummaries,
  decodeApproverOption,
  encodeApproverOption,
  workflowStageKindLabel
} from "@/components/app/logic/workflowAgents";
import { WorkflowAgentAvatar } from "./WorkflowAgentAvatar";
import { changeStageKind, isStageReady } from "@/components/app/logic/workflowStages";
import { WorkflowDirectFields } from "./WorkflowDirectFields";
import { WorkflowAgentFields } from "./WorkflowAgentFields";

function parseStageKind(value: string): LoopRoleKind {
  if (value === "connector-action" || value === "condition" || value === "reviewer" || value === "approval") return value;
  return "writer";
}

export function WorkflowStageEditor({ stage, stages, expanded, onToggle, index, count, bots, onChange: replace, onInvalid, onRemove, onMove, ...agentFields }: WorkflowStageEditorProps) {
  const onChange = (change: Partial<Omit<typeof stage, "kind" | "type">>) => replace({ ...stage, ...change });
  const direct = stage.kind === "connector-action" || stage.kind === "condition";
  const bot = bots.find((entry) => entry.id === stage.botId);
  const contentId = useId();
  const triggerId = useId();
  const isApproval = stage.kind === "approval";
  const orgMembers = useActiveOrgMembers(expanded && isApproval);
  const [agent] = buildWorkflowAgentSummaries([stage], agentFields.tools, bots);
  const needsDetails = !isStageReady(stage) || !!loopReworkError(stages);
  const approverValue = encodeApproverOption(stage.approval?.approver);
  const selectedUserId = stage.approval?.approver.kind === "user" ? stage.approval.approver.userId : null;
  const userInRoster = selectedUserId ? orgMembers.members.some((member) => member.userId === selectedUserId) : true;

  return <li className="overflow-hidden rounded-lg border bg-card">
    <div className="flex items-center gap-1 p-2">
      <Button id={triggerId} variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-3 px-2 py-2 text-left"
        aria-expanded={expanded} aria-controls={contentId} onClick={onToggle}>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground ${expanded ? "" : "-rotate-90"}`} aria-hidden="true" />
        <WorkflowAgentAvatar agent={agent} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{index + 1}. {stage.name.trim() || "Untitled stage"}</span>
          <span className="block truncate text-xs font-normal text-muted-foreground">
            {workflowStageKindLabel(stage.kind)} · {agent.toolLabel}{needsDetails ? " · Needs details" : ""}
          </span>
        </span>
      </Button>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon" disabled={index === 0} aria-label={`Move stage ${index + 1} up`} onClick={() => onMove(-1)}><ArrowUp className="size-3.5" aria-hidden="true" /></Button>
        <Button variant="ghost" size="icon" disabled={index === count - 1} aria-label={`Move stage ${index + 1} down`} onClick={() => onMove(1)}><ArrowDown className="size-3.5" aria-hidden="true" /></Button>
        <Button variant="ghost" size="icon" disabled={count === 1} aria-label={`Remove stage ${index + 1}`} onClick={onRemove}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
      </div>
    </div>
    <div id={contentId} aria-labelledby={triggerId} hidden={!expanded}>
      {expanded ? <div className="space-y-4 border-t p-4">
        <Field label="Stage name"><Input value={stage.name} onChange={(event) => onChange({ name: event.target.value })} /></Field>
        <Field label="Stage type"><Select value={stage.kind} onChange={(event) => {
          const nextKind = parseStageKind(event.target.value);
          onInvalid(false);
          replace(changeStageKind(stage, nextKind, agentFields.tools[0]?.id ?? ""));
        }}>
          <option value="writer">Work — implement, test, or make changes</option>
          <option value="reviewer">Review — approve or request changes</option>
          <option value="connector-action">Connector action — call a tool</option>
          <option value="condition">Condition — choose a branch</option>
          <option value="approval">Approval — wait for a decision</option>
        </Select></Field>
        <p className="select-text break-all text-xs text-muted-foreground">Stage ID · {stage.id}</p>
        {direct ? <WorkflowDirectFields key={stage.kind} stage={stage} stages={stages} index={index} onChange={replace} onInvalid={onInvalid} /> : isApproval ? (
          <div className="space-y-4">
            <Field label="Who can approve">
              <Select
                value={approverValue}
                onChange={(event) => onChange({
                  approval: {
                    ...stage.approval,
                    approver: decodeApproverOption(event.target.value)
                  }
                })}
              >
                <option value="me">Me</option>
                <optgroup label="By role">
                  <option value="role:admin">Any admin or owner</option>
                  <option value="role:owner">Any owner</option>
                  <option value="role:builder">Any builder, admin, or owner</option>
                  <option value="role:member">Any organisation member</option>
                </optgroup>
                {orgMembers.members.length > 0 || (selectedUserId && !userInRoster) ? (
                  <optgroup label={orgMembers.org ? `Members of ${orgMembers.org.org.name}` : "Specific member"}>
                    {selectedUserId && !userInRoster ? (
                      <option value={`user:${selectedUserId}`}>Selected member ({selectedUserId})</option>
                    ) : null}
                    {orgMembers.members.map((member) => (
                      <option key={member.userId} value={`user:${member.userId}`}>
                        {memberDisplayName(member)} ({roleLabel(member.role)})
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </Select>
            </Field>
            <Field label="Expires after (hours)">
              <Input
                type="number"
                min={1}
                max={ORG_LIMITS.approvalMaxLifetimeHours}
                value={stage.approval?.expiresInHours ?? 72}
                onChange={(event) => {
                  const parsed = Number.parseInt(event.target.value, 10);
                  const expiresInHours = Number.isFinite(parsed)
                    ? Math.min(ORG_LIMITS.approvalMaxLifetimeHours, Math.max(1, parsed))
                    : 72;
                  onChange({
                    approval: {
                      ...stage.approval,
                      approver: stage.approval?.approver ?? { kind: "role", role: "admin" },
                      expiresInHours
                    }
                  });
                }}
              />
            </Field>
            <Field label="Files to attach for review (optional)">
              <Input
                value={(stage.approval?.reviewFiles ?? []).join(", ")}
                placeholder="e.g. CHANGELOG.md, drafts/release-notes.md"
                onChange={(event) => {
                  const reviewFiles = event.target.value
                    .split(/[,\n]/)
                    .map((entry) => entry.trim())
                    .filter(Boolean);
                  onChange({
                    approval: {
                      ...stage.approval,
                      approver: stage.approval?.approver ?? { kind: "role", role: "admin" },
                      ...(reviewFiles.length > 0 ? { reviewFiles } : { reviewFiles: undefined })
                    }
                  });
                }}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Workspace-relative text or Markdown files to snapshot for the approver. Earlier stages’ Markdown summaries and any files or links they report are also attached automatically.
              </p>
            </Field>
            <Field label="If the request expires">
              <Select value={stage.approval?.onTimeout ?? ""} onChange={event => {
                const value = event.target.value;
                onChange({ approval: { ...stage.approval, approver: stage.approval?.approver ?? { kind: "me" },
                  onTimeout: value === "reject" || value === "approve" || value === "cancel" ? value : undefined } });
              }}>
                <option value="">Pause for review</option><option value="reject">Reject</option>
                <option value="cancel">Cancel run</option><option value="approve">Approve automatically</option>
              </Select>
            </Field>
            {approverValue === "me" ? <Field label="Notify me">
              <Select value={(stage.approval?.channels ?? ["desktop", "phone"]).join(",")} onChange={event => {
                const value = event.target.value;
                onChange({ approval: { ...stage.approval, approver: { kind: "me" },
                  channels: value === "desktop" ? ["desktop"] : value === "phone" ? ["phone"] : ["desktop", "phone"] } });
              }}>
                <option value="desktop,phone">Desktop and phone</option><option value="desktop">Desktop</option><option value="phone">Phone</option>
              </Select>
            </Field> : !orgMembers.org ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <span>Approval stages notify your active organisation. Join or create one before running this workflow.</span>
                {orgMembers.openSettings ? (
                  <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 text-xs text-foreground" onClick={orgMembers.openSettings}>
                    Open Organisations
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Requests are sent through {orgMembers.org.org.name}. Approvers receive an Inbox item and push notification; rejecting sends the workflow back for rework.
              </p>
            )}
          </div>
        ) : (
          <>
            <Field label="Assigned to"><Select value={stage.botId ?? ""} onChange={(event) => {
              const selected = bots.find((entry) => entry.id === event.target.value);
              const matchedProvider = selected ? matchProviderInstance(agentFields.providers, selected.binding.kind, selected.binding.instanceId) : null;
              onChange(selected ? { botId: selected.id, toolId: selected.binding.kind, instanceId: matchedProvider?.instanceId ?? selected.binding.instanceId, model: selected.binding.model }
                : { botId: null, toolId: agentFields.tools[0]?.id ?? "", instanceId: null, model: null });
            }}>
              <option value="">Nora / agent</option>
              {stage.botId && !bot ? <option value={stage.botId}>Unavailable bot ({stage.botId})</option> : null}
              {bots.map((entry) => {
                const matchedProvider = matchProviderInstance(agentFields.providers, entry.binding.kind, entry.binding.instanceId);
                const unavailableReason = !matchedProvider ? "provider disabled" : null;
                return <option key={entry.id} value={entry.id} disabled={!!unavailableReason}>
                  <span className="inline-flex min-w-0 items-center gap-2"><BotAvatar avatar={entry.avatar} size={24} className="shrink-0" /><span className="truncate">{entry.name}{unavailableReason ? ` (${unavailableReason})` : ""}</span></span>
                </option>;
              })}
            </Select></Field>
            {stage.botId ? <p className="text-xs text-muted-foreground">{bot ? `${bot.name} uses ${bot.binding.kind} / ${modelName(bot.binding.model)}. Its latest instructions and model are applied when the run starts.` : "Choose an available bot."}</p>
              : <WorkflowAgentFields {...agentFields} tools={agentFields.tools} value={stage} onChange={onChange} />}
          </>
        )}
        {!direct ? <>
        <Field label={isApproval ? "If rejected, return to" : "If this stage needs rework, return to"}>
          <Select value={stage.reworkStageId ?? ""} onChange={(event) => onChange({ reworkStageId: event.target.value || null })}>
            <option value="">Stage 1 (default)</option>
            {stage.reworkStageId && !stages.slice(0, index + 1).some((entry) => entry.id === stage.reworkStageId && entry.kind === "writer")
              ? <option value={stage.reworkStageId}>Invalid destination — choose a work stage</option> : null}
            {stages.slice(0, index + 1).filter((entry) => entry.kind === "writer").map((entry) =>
              <option key={entry.id} value={entry.id}>{stages.indexOf(entry) + 1}. {entry.name || "Untitled stage"}</option>)}
          </Select>
        </Field>
        {stage.kind === "reviewer" ? <p className="text-xs text-muted-foreground">Reviewers are instructed to inspect without changing files; run commands and tests in a work stage.</p> : null}
        <Field label={isApproval ? "What should the approver review?" : "Stage instructions"}><Textarea className="min-h-24 resize-none" value={stage.instructions} maxLength={20000}
          onChange={(event) => onChange({ instructions: event.target.value })} /></Field>
        </> : null}
        <Button variant="outline" size="sm" onClick={onToggle}>Done</Button>
      </div> : null}
    </div>
  </li>;
}
