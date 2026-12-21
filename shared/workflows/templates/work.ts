import type { WorkflowTemplate } from "@shared/types/workflows/workflowTemplate.types";

/** Templates for writing, research, planning, and operations work that never touches code. */
export const WORK_TEMPLATES: readonly WorkflowTemplate[] = [
  { id: "draft-edit-approve", title: "Draft, edit, approve", glyph: "pen", roles: ["writing", "product", "operations", "general"],
    goalHint: "What should it write, for whom, and in what tone? For example \"A launch announcement for existing customers, friendly and brief\".",
    summary: "An agent drafts, a second one edits for clarity and tone, and you decide what goes out.",
    steps: [
      { kind: "writer", name: "Draft", instructions: "Write the first draft of what the goal describes. State any assumption you had to make, and keep it in the voice the goal asks for." },
      { kind: "reviewer", name: "Edit", instructions: "Edit the draft for clarity, structure, and tone, and check every factual claim against the goal. Approve only if it is ready for a person to read; otherwise say what to change." },
      { kind: "approval", name: "Your approval", instructions: "The draft was written and edited. Approve to finish, or reject to send it back for another pass." }
    ] },
  { id: "research-brief", title: "Research brief", glyph: "search", roles: ["research", "product", "general"],
    goalHint: "What do you want to find out, and what decision will it feed? For example \"How do competitors price team plans?\"",
    summary: "Research a question, check the claims, and deliver a short brief with sources.",
    steps: [
      { kind: "writer", name: "Research", instructions: "Research the question in the goal. Collect the strongest evidence for each finding and note where sources disagree." },
      { kind: "reviewer", name: "Fact-check", instructions: "Check each finding against its source. Reject any claim the evidence does not support and list what is missing." },
      { kind: "writer", name: "Write the brief", instructions: "Write a one-page brief for the goal: the answer first, then the evidence, the caveats, and the sources." }
    ] },
  { id: "competitor-scan", title: "Competitor scan", glyph: "compass", roles: ["product", "research", "operations"],
    goalHint: "Which topic or product area, and which competitors matter most?",
    summary: "Compare how competitors handle a topic and recommend where to differentiate.",
    steps: [
      { kind: "writer", name: "Gather", instructions: "Collect what the main competitors offer for the topic in the goal: features, pricing, and how they position it. Cite where you found each point." },
      { kind: "writer", name: "Compare", instructions: "Compare them in a table, then recommend two or three places where we could differentiate and explain why." },
      { kind: "approval", name: "Your review", instructions: "The comparison is ready. Approve to finish, or reject to ask for a deeper look." }
    ] },
  { id: "spec-to-plan", title: "Turn an idea into a plan", glyph: "plan", roles: ["product", "operations", "general"],
    goalHint: "Describe the idea in a few sentences: the problem, who it is for, and any deadline.",
    summary: "Shape a rough idea into a scoped plan, stress-test it, and confirm it with you.",
    steps: [
      { kind: "writer", name: "Shape the plan", instructions: "Turn the idea in the goal into a plan: the problem, the outcome, scope and non-goals, the steps, and the open questions." },
      { kind: "reviewer", name: "Stress-test", instructions: "Look for gaps, unstated assumptions, and risks in the plan. Approve only if a team could start from it; otherwise list what is missing." },
      { kind: "approval", name: "Your sign-off", instructions: "The plan was shaped and challenged. Approve to finish, or reject to rework it." }
    ] },
  { id: "weekly-report", title: "Weekly status report", glyph: "report", roles: ["operations", "product", "general"],
    goalHint: "Paste this week's notes, or list what shipped, what is in progress and what is blocked.",
    summary: "Turn your notes and updates into a clear weekly report you approve before sharing.",
    steps: [
      { kind: "writer", name: "Compile", instructions: "From the material in the goal, write a weekly report with what shipped, what is in progress, what is blocked, and what is next." },
      { kind: "reviewer", name: "Check", instructions: "Check the report for anything unsupported by the material, missing blockers, or vague wording. Approve only when every statement is backed." },
      { kind: "approval", name: "Your approval", instructions: "The report is ready to share. Approve to finish, or reject to revise it." }
    ] },
  { id: "process-documentation", title: "Document a process", glyph: "report", roles: ["operations", "writing", "general"],
    goalHint: "Which process should be documented, and who will follow the guide?",
    summary: "Write a step-by-step guide for a process and test that someone new could follow it.",
    steps: [
      { kind: "writer", name: "Write the guide", instructions: "Write a numbered, step-by-step guide for the process in the goal, with who does each step, what they need, and what done looks like." },
      { kind: "reviewer", name: "Walk it through", instructions: "Follow the guide as someone new to the process would. Approve only if no step is ambiguous or missing; otherwise list each gap." }
    ] }
];
