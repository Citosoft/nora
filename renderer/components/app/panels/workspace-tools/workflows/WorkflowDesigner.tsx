import { useProjectBots } from "@/components/app/hooks/useProjectBots";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import type { WorkflowDesignerProps } from "@/components/app/types/workflowSurface.types";
import type { LoopDefinitionDraft, LoopDesignerStep } from "@/components/app/types/loopDesigner.types";
import { noraLoopClient } from "@/components/app/clients/noraLoopClient";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useOptionalSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import { buildWorkflowAgentSummaries } from "@/components/app/logic/workflowAgents";
import { branchError } from "@shared/loops/steps";
import { isStageReady, moveWorkflowStage, newWorkflowStage } from "@/components/app/logic/workflowStages";
import { newWorkflowDraft, workflowDraftFromDefinition, workflowDraftFromTemplate, workflowPayloadFromDraft } from "@/components/app/logic/workflowDraft";
import { loopTriggerFromDraft } from "@/components/app/logic/workflowTriggerDraft";
import { workflowChainSources } from "@/components/app/logic/workflowTriggerSources";
import { isAgentToolAvailable } from "@shared/agentToolState";
import { loopReworkError } from "@shared/loopStages";
import { isLoopLimitsDraftValid } from "@shared/loopLimits";
import { Field } from "@/components/app/shared/Field";
import { WizardProgress } from "@/components/app/shared/WizardProgress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { WorkflowAgentList } from "./WorkflowAgentList";
import { WorkflowLimitsFields } from "./WorkflowLimitsFields";
import { WorkflowTriggerFields } from "./WorkflowTriggerFields";
import { WorkflowStageEditor } from "./WorkflowStageEditor";
import { WorkflowStepHeader } from "./WorkflowStepHeader";
import { WorkflowSurface } from "./WorkflowSurface";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

const STEPS: LoopDesignerStep[] = ["trigger", "basics", "stages", "limits"];
const COPY = {
  trigger: { title: "When should this run?", description: "Run it yourself, or let Nora start it on a schedule, when a connected app changes, or after another workflow." },
  basics: { title: "Name the workflow", description: "Define a reusable process. Choose its goal each time you run it." },
  stages: { title: "Define the stages", description: "Add as many stages as you need, in the order they should run. Choose work, review, approval, connector action or condition." },
  limits: { title: "Set guardrails", description: "Set runtime limits and review the stages before saving." }
};
function isStepValid(step: LoopDesignerStep, draft: LoopDefinitionDraft, now: Date): boolean {
  switch (step) {
    case "trigger": return loopTriggerFromDraft(draft.trigger, now).ok;
    case "basics": return !!draft.name.trim();
    case "stages": return draft.stages.length > 0 && draft.stages.every(isStageReady) && !branchError(draft.stages) && !loopReworkError(draft.stages);
    case "limits": return isLoopLimitsDraftValid(draft);
  }
}

export function WorkflowDesigner({ projectId, agentCatalog, definition, template, otherDefinitions, onBack, onSaved }: WorkflowDesignerProps) {
  const openProviderSettings = useOptionalSessionCenterPorts()?.providerSetup.openProviderSettings;
  const { boot, store } = useNativeRuntimePorts();
  const tools = useMemo(
    () => agentCatalog.filter((tool) => isAgentToolAvailable(tool) && boot.providers.some((provider) => provider.kind === tool.id)),
    [agentCatalog, boot.providers]
  );
  const enabledProviders = useMemo(
    () => boot.providers.filter((provider) => tools.some((tool) => tool.id === provider.kind)),
    [boot.providers, tools]
  );
  const workspace = boot.workspaces.find((entry) => entry.id === projectId) ?? null;
  const nativeWorkspace = workspace?.workspace ?? null;
  const nativeWorkspaceKey = nativeWorkspace ? JSON.stringify(nativeWorkspace) : null;
  const catalogs = useMemo(() => nativeWorkspace ? checkoutModelCatalog({ client: store.client, workspace: nativeWorkspace }) : null,
    [store.client, nativeWorkspaceKey]);
  const bots = useProjectBots(projectId);
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState<LoopDefinitionDraft>(() => {
    if (definition) return workflowDraftFromDefinition(definition, now);
    const id = `loop-${crypto.randomUUID()}`;
    const toolId = tools[0]?.id ?? "";
    return template ? workflowDraftFromTemplate(template, id, toolId, now) : newWorkflowDraft(id, toolId, now);
  });
  const chainSources = useMemo(() => workflowChainSources(otherDefinitions, draft.id), [otherDefinitions, draft.id]);
  const [expandedStageId, setExpandedStageId] = useState<string | null>(() => definition || template ? null : draft.stages[0]?.id ?? null);
  const [step, setStep] = useState<LoopDesignerStep>("trigger");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const index = STEPS.indexOf(step);
  const [invalidId, setInvalidId] = useState<string | null>(null);
  const valid = !invalidId && STEPS.every((entry) => isStepValid(entry, draft, now));
  const needsTool = draft.stages.some((stage) => stage.kind === "writer" || stage.kind === "reviewer");
  const unavailableBot = draft.stages.some((stage) => stage.kind !== "approval" && stage.botId && !bots.some((bot) => bot.id === stage.botId));
  const addStage = () => {
    const stage = newWorkflowStage(tools[0]?.id ?? "", draft.stages.length + 1);
    setDraft((current) => ({ ...current, stages: [...current.stages, stage] }));
    setExpandedStageId(stage.id);
  };
  const save = async () => {
    if (!valid || unavailableBot) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      onSaved(await noraLoopClient.saveLoopDefinition({ projectId, definition: workflowPayloadFromDraft(draft, now) }));
    } catch (error) { setErrorMessage(readIpcErrorMessage(error, "Unable to save workflow.")); }
    finally { setIsSaving(false); }
  };
  return <WorkflowSurface title={definition ? `Edit ${definition.name}` : "New workflow"} onBack={onBack} footer={<>
    <Button variant="outline" onClick={() => index ? setStep(STEPS[index - 1]) : onBack()}>
      {index ? <ArrowLeft className="size-4" aria-hidden="true" /> : null}{index ? "Back" : "Cancel"}
    </Button>
    {index < STEPS.length - 1 ? <Button className="ml-auto" disabled={!isStepValid(step, draft, now) || (needsTool && !tools.length)}
      onClick={() => setStep(STEPS[index + 1])}>Continue<ArrowRight className="size-4" aria-hidden="true" /></Button>
      : <Button className="ml-auto" disabled={isSaving || !valid || unavailableBot || (needsTool && !tools.length)} onClick={() => void save()}>
        {isSaving ? "Saving…" : definition ? "Save changes" : "Create workflow"}</Button>}
  </>}>
    <WizardProgress ariaLabel="Workflow setup" steps={STEPS.map((id) => ({ id, title: COPY[id].title }))} activeStep={step} onStepChange={setStep} />
    <WorkflowStepHeader {...COPY[step]} />
    {step === "trigger" ? <WorkflowTriggerFields draft={draft.trigger} workspaceId={projectId} sources={chainSources}
      onChange={(patch) => setDraft((current) => ({ ...current, trigger: { ...current.trigger, ...patch } }))} /> : null}
    {step === "basics" ? <div className="space-y-6">
      <Field label="Workflow name"><Input autoFocus value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} /></Field>
      <Field label="Description (optional)"><Textarea className="min-h-24 resize-none" maxLength={2000} value={draft.description}
        onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></Field>
      <Field label="Default goal (optional)"><Textarea className="min-h-20 resize-none" maxLength={4000} value={draft.defaultGoal}
        placeholder="For a workflow that repeats the same job, such as Write this week's status report"
        onChange={(event) => setDraft((current) => ({ ...current, defaultGoal: event.target.value }))} /></Field>
      <p className="-mt-3 text-xs text-muted-foreground">{draft.defaultGoal.trim()
        ? "Every run starts with this goal, and scheduled or automatic runs use it. You can still change it before a manual run."
        : "Leave empty to be asked what each run should do."}</p>
      {draft.defaultGoal.trim() ? null : <Field label="Goal prompt (optional)"><Input maxLength={300} value={draft.goalHint} placeholder="Shown when the workflow is run, e.g. Describe the change you want"
        onChange={(event) => setDraft((current) => ({ ...current, goalHint: event.target.value }))} /></Field>}
      <p className="text-sm leading-6 text-muted-foreground">Define the work end to end: implementation with Claude or Nora, code review with your review bot, then testing with your QA bot. Each stage receives earlier results and shares the same working files.</p>
    </div> : null}
    {step === "stages" ? <div className="space-y-4">
      <ol className="space-y-3">{draft.stages.map((stage, stageIndex) => <WorkflowStageEditor key={stage.id}
        stage={stage} stages={draft.stages} expanded={expandedStageId === stage.id}
        onToggle={() => !invalidId && setExpandedStageId((current) => current === stage.id ? null : stage.id)} index={stageIndex} count={draft.stages.length} bots={bots} tools={tools} providers={enabledProviders} catalogs={catalogs}
        onChange={(partial) => setDraft((current) => ({ ...current, stages: current.stages.map((entry) => entry.id === stage.id ? partial : entry) }))}
        onInvalid={invalid => setInvalidId(invalid ? stage.id : null)}
        onRemove={() => {
          if (invalidId === stage.id) setInvalidId(null);
          setDraft((current) => ({ ...current, stages: current.stages.filter((entry) => entry.id !== stage.id) }));
          setExpandedStageId((current) => current === stage.id ? null : current);
        }}
        onMove={(direction) => setDraft((current) => ({ ...current, stages: moveWorkflowStage(current.stages, stageIndex, direction) }))} />)}</ol>
      <Button variant="outline" size="sm" disabled={!tools.length} onClick={addStage}>
        <Plus className="size-3.5" aria-hidden="true" />Add stage</Button>
      <p className="text-xs leading-5 text-muted-foreground">Stages run in order. Work stages can edit files; review stages inspect them. If a stage needs more work or requests changes, later stages wait and the workflow returns to that stage’s configured rework destination with feedback. It continues until every stage succeeds or a guardrail is reached.</p>
    </div> : null}
    {step === "limits" ? <div className="space-y-8">
      <WorkflowLimitsFields value={draft} onChange={(limits) => setDraft((current) => ({ ...current, ...limits }))} />
      <WorkflowAgentList agents={buildWorkflowAgentSummaries(draft.stages, tools, bots)} />
    </div> : null}
    {!tools.length ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
      <p className="min-w-0 flex-1">Enable or install a provider in Settings → Providers before creating a workflow.</p>
      {openProviderSettings && <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs text-foreground" onClick={openProviderSettings}>Open Providers</Button>}
    </div> : null}
    {unavailableBot ? <p role="alert" className="text-sm text-destructive">A selected bot is unavailable. Choose another bot or agent.</p> : null}
    {errorMessage ? <p role="alert" className="text-sm text-destructive">{errorMessage}</p> : null}
  </WorkflowSurface>;
}
