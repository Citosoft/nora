import type { Conversation, ConversationRun, RuntimeRequest, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import { NORA_CHAT } from "@shared/bots/noraChat";
import type { BotDefinition, ChatBotProfile } from "@shared/types/bots/bots.types";
import type { RemoteProject } from "@shared/types/remote-access/runtimeApi.types";

export const demoRuntimeId = "nora-demo-computer";
export const demoProjects: RemoteProject[] = [{ id: "demo-studio", name: "Demo Studio", kind: "repository" }, { id: "demo-personal", name: "Personal", kind: "personal" }];
export const demoProvider = { kind: "claude", instanceId: "demo-claude", model: "claude-opus", reasoning: null, permissionPolicy: "ask" } as const;
export const demoBots: BotDefinition[] = [
  { id: "atlas", name: "Atlas", role: "Coding companion", instructions: "Help build and review the demo project.",
    binding: demoProvider, avatar: { seed: 7, shape: "squircle", palette: "teal", eyes: "dot" }, scope: { kind: "global" }, revision: 1 },
  { id: "nova", name: "Nova", role: "Quality reviewer", instructions: "Review changes and explain test results.",
    binding: demoProvider, avatar: { seed: 23, shape: "flower", palette: "violet", eyes: "oval" }, scope: { kind: "global" }, revision: 1 },
  { id: "scout", name: "Scout", role: "Research assistant", instructions: "Find and summarise background reading.",
    binding: demoProvider, avatar: { seed: 41, shape: "cloud", palette: "coral", eyes: "pupil" }, scope: { kind: "global" }, revision: 1 },
  { id: "juno", name: "Juno", role: "Planner", instructions: "Keep the week organised.",
    binding: demoProvider, avatar: { seed: 58, shape: "ghost", palette: "blue", eyes: "oval" }, scope: { kind: "global" }, revision: 1 },
  { id: "mira", name: "Mira", role: "Customer support", instructions: "Draft replies to customer emails.",
    binding: demoProvider, avatar: { seed: 64, shape: "pill", palette: "green", eyes: "oval" }, scope: { kind: "global" }, revision: 1 },
  { id: "otis", name: "Otis", role: "Social posts", instructions: "Write and schedule social posts.",
    binding: demoProvider, avatar: { seed: 77, shape: "pebble", palette: "pink", eyes: "dot" }, scope: { kind: "global" }, revision: 1 },
  { id: "pip", name: "Pip", role: "Bookkeeping", instructions: "Keep track of invoices.",
    binding: demoProvider, avatar: { seed: 85, shape: "egg", palette: "amber", eyes: "pupil" }, scope: { kind: "global" }, revision: 1 }
];
/** A bot's direct chat, as the computer creates it. */
export function demoBotConversation(id: string, bot: ChatBotProfile, now: string, workspaceId = "demo-studio"): Conversation {
  const scope = bot.scope.kind === "global" ? { kind: "global" as const } : bot.scope;
  return { ...demoConversation(id, bot.name, now, workspaceId), direct: { botId: bot.id, name: bot.name, role: bot.role, avatar: bot.avatar, scope, workspaceId, retiredAt: null } };
}
export function demoConversation(id: string, title: string, now: string, projectId = "demo-studio"): Conversation {
  return { id, title, workspace: { projectId, environmentId: "demo-desktop", checkoutId: "demo-main", path: "/demo/studio", branch: "demo", access: "write" },
    provider: demoProvider, parentId: null, nativeConversationId: null, archivedAt: null, createdAt: now, updatedAt: now, queuePaused: false };
}
export function demoRun(id: string, conversationId: string, instruction: string, state: ConversationRun["state"], now: string): ConversationRun {
  return { id, conversationId, instruction, state, attemptId: id + "-attempt", nativeTurnId: null, createdAt: now, updatedAt: now, failure: null, usage: null, review: "pending" };
}
export function demoView(conversation: Conversation, runs: ConversationRun[] = [], items: TimelineItem[] = [], requests: RuntimeRequest[] = []): ConversationView {
  const finished = new Set(["completed", "failed", "interrupted"]);
  return { header: { schemaVersion: 1, cursor: 0, conversation, activeRuns: runs.filter(r => !finished.has(r.state)), queuedRuns: [], pendingRequests: requests, backgroundTasks: [] },
    items, nextBefore: null, runHistory: { runs, nextBefore: null } };
}
/** A reply with everything that is wider than a phone, so demo mode shows that it scrolls inside its bubble. */
const demoInvoices = `Two invoices are overdue. I've written a polite reminder for each.

| Invoice | Customer | Amount | Due | What happened so far |
| --- | --- | ---: | --- | --- |
| INV-1042 | Harbour Lane Studio | £1,240.00 | 2 weeks ago | Reminder sent on Monday, no answer yet |
| INV-1057 | Fernhill Books | £380.50 | 3 days ago | First reminder is drafted |

What I suggest:

- **Harbour Lane Studio**: call them, because they usually pay within a day of a call and the second reminder is easy to miss.
- **Fernhill Books**: send the draft as it is.

\`\`\`csv
invoice,customer,amount,due,status,last_contacted,contact_email,next_step
INV-1042,Harbour Lane Studio,1240.00,overdue,reminded,Monday,accounts@harbourlane.example,call
\`\`\``;
const demoPatch = `diff --git a/src/greeting.ts b/src/greeting.ts
--- a/src/greeting.ts
+++ b/src/greeting.ts
@@ -1,4 +1,5 @@
 export function greeting(name: string): string {
-  return "Hello " + name;
+  const trimmed = name.trim();
+  return trimmed ? \`Hello, \${trimmed}\` : "Hello";
 }
 `;
function demoReview(now: string): TimelineItem {
  const file = { beforeMode: "100644" as const, afterMode: "100644" as const, beforeHash: null, afterHash: null };
  return { id: "demo-review", runId: "demo-completed-run", createdAt: now, kind: "review", result: { status: "ready", scope: "turn", attribution: "observed", baselineAt: now, capturedAt: now, changes: [
    { ...file, path: "src/greeting.ts", kind: "modified", patch: demoPatch, presentation: "text" },
    { ...file, path: "assets/logo.png", kind: "modified", patch: null, presentation: "binary" }
  ] } };
}
export function seedThreads(now: string): Map<string, ConversationView> {
  const chat = demoConversation("demo-welcome", "Explore Nora", now);
  const approval = demoConversation("demo-approval", "Review the release changes", now);
  const question = demoConversation("demo-question", "Plan the next feature", now);
  const completed = demoConversation("demo-completed", "Check the release", now);
  const running = demoConversation("demo-running", "Review accessibility", now);
  const base = { attemptId: "demo-attempt", status: "pending" as const, createdAt: now, expiresAt: new Date(Date.parse(now) + 86_400_000).toISOString() };
  const requests: RuntimeRequest[] = [
    { ...base, id: "demo-approval-request", runId: "demo-approval-run", nativeId: "demo-approval-native", title: "Run the release checks?", kind: "approval",
      details: { kind: "command", command: "npm run check", workingDirectory: "/demo/studio", reason: "Verify the sample changes before release. No command will actually run in demo mode." },
      options: [{ id: "allow", label: "Allow", intent: "allow", scope: "once" }, { id: "deny", label: "Decline", intent: "deny", scope: "once" }] },
    { ...base, id: "demo-question-request", runId: "demo-question-run", nativeId: "demo-question-native", title: "Choose the next feature", kind: "question",
      questions: [{ id: "feature", text: "Which feature should we explore next?", options: ["Offline access", "Notifications"], multiple: false, allowOther: true },
        { id: "platforms", text: "Where should it ship first?", options: ["iPhone", "Web", "Desktop"], multiple: true, allowOther: true },
        { id: "notes", text: "Anything else the plan should cover?", options: [], multiple: false, required: false }] }
  ];
  const message = (id: string, runId: string, text: string): TimelineItem => ({ id, runId, createdAt: now, kind: "message", role: "assistant", text, complete: true });
  const earlier = (minutes: number): string => new Date(Date.parse(now) - minutes * 60_000).toISOString();
  const nova = demoBotConversation("demo-nova", demoBots[1]!, earlier(12));
  const scout = demoBotConversation("demo-scout", demoBots[2]!, earlier(3));
  const scoutWork: Conversation = { ...demoConversation("demo-scout-work", "Compare offline storage options", earlier(2)), parentId: scout.id };
  const nora = demoBotConversation("demo-nora", NORA_CHAT, earlier(40));
  const told = (id: string, bot: BotDefinition, minutes: number, ask: string, reply: string): [string, ConversationView] => {
    const chat = demoBotConversation(id, bot, earlier(minutes));
    return [id, demoView(chat, [demoRun(`${id}-run`, id, ask, "completed", earlier(minutes))], [
      { ...message(`${id}-ask`, `${id}-run`, ask), role: "user", createdAt: earlier(minutes + 1) } as TimelineItem,
      { ...message(`${id}-reply`, `${id}-run`, reply), createdAt: earlier(minutes) }])];
  };
  return new Map([
    told("demo-mira", demoBots[4]!, 190, "Any emails I should see?", "Three replies are drafted. One customer is asking about a refund, so read that one first."),
    told("demo-otis", demoBots[5]!, 26 * 60, "Draft a post about the release", "Here's a draft for the release, with a shorter version for mobile. Connect Notion and I can pull the details straight from your release notes.\n\nConnect Notion"),
    told("demo-pip", demoBots[6]!, 3 * 24 * 60, "What's overdue?", demoInvoices),
    [nora.id, demoView(nora, [demoRun("demo-nora-run", nora.id, "What needs me today?", "completed", earlier(40))], [
      { ...message("demo-nora-ask", "demo-nora-run", "What needs me today?"), role: "user", createdAt: earlier(41) } as TimelineItem,
      { ...message("demo-nora-reply", "demo-nora-run", "Two things: the release checks need your approval, and there's a question about the next feature. Scout is still researching."), createdAt: earlier(40) }])],
    [nova.id, demoView(nova, [demoRun("demo-nova-run", nova.id, "How are the tests looking?", "completed", earlier(12))], [
      { ...message("demo-nova-ask", "demo-nova-run", "How are the tests looking?"), role: "user", createdAt: earlier(13) } as TimelineItem,
      { ...message("demo-nova-reply", "demo-nova-run", "All **128 tests** pass. One is slow, so I'd split it next."), createdAt: earlier(12) }])],
    [scout.id, demoView(scout, [demoRun("demo-scout-run", scout.id, "Compare offline storage options", "running", earlier(3))], [
      { ...message("demo-scout-ask", "demo-scout-run", "Compare offline storage options"), role: "user", createdAt: earlier(3) } as TimelineItem])],
    [scoutWork.id, demoView(scoutWork, [demoRun("demo-scout-work-run", scoutWork.id, "Compare offline storage options", "running", earlier(2))], [
      { id: "demo-scout-activity", runId: "demo-scout-work-run", createdAt: earlier(1), kind: "tool", label: "report_activity", output: "Comparing storage limits in each browser", state: "completed", details: { category: "integration", detail: "nora" } }])],
    [chat.id, demoView(chat, [], [message("demo-intro", "demo-intro-run", "Welcome to Nora’s offline demo. Try sending a message, starting a chat, talking to a bot, answering requests in your inbox, or changing settings. All responses are simulated; no computer is connected and no code is executed.")])],
    [approval.id, demoView(approval, [demoRun("demo-approval-run", approval.id, "Review the release changes", "awaiting-approval", now)],
      [message("demo-review-message", "demo-approval-run", "The sample changes are ready. May I run the release checks?")], [requests[0]!])],
    [question.id, demoView(question, [demoRun("demo-question-run", question.id, "Plan the next feature", "awaiting-input", now)], [], [requests[1]!])],
    [completed.id, demoView(completed, [demoRun("demo-completed-run", completed.id, "Check the release", "completed", now)],
      [message("demo-completed-message", "demo-completed-run", "The sample release checks passed. This is a simulated result."),
       { id: "demo-tool", runId: "demo-completed-run", createdAt: now, kind: "tool", label: "Run checks", output: "Sample checks: 12 passed", state: "completed", details: { category: "command", input: "npm run check", exitCode: 0 } }, demoReview(now)])],
    [running.id, demoView(running, [demoRun("demo-running-run", running.id, "Review accessibility", "running", now)],
      [message("demo-running-message", "demo-running-run", "This sample task is running. Try the Stop control to interrupt it.")])]
  ]);
}
