import type { RoleProfile, RoleSelection, RoleSnapshot, Personalization } from "@shared/types/personalization/roles.types";
import { roleSelectionSchema } from "./contracts";

export const roleProfiles: readonly RoleProfile[] = [
  { id: "developer", label: "Developer",
    starters: [
      { label: "Inspect a codebase", prompt: "Map the main entry points and trace one user action through the code. Point me to the relevant files and tests." },
      { label: "Investigate a bug", prompt: "Help me reproduce a bug, isolate the cause and propose a regression test. Start by asking what I observed." },
      { label: "Plan a change", prompt: "Help me scope a change. Identify affected components, dependencies and verification steps before editing." }
    ],
    guidance: "Establish constraints, inspect relevant code, verify behavior and distinguish observed changes from authorship." },
  { id: "designer", label: "Designer",
    starters: [
      { label: "Shape a design brief", prompt: "Turn my notes into a design brief covering the audience, user goal, constraints and success criteria." },
      { label: "Compare interactions", prompt: "Compare two ways to design this interaction. Include keyboard access, error recovery and the tradeoffs for first-time users." },
      { label: "Improve interface copy", prompt: "Review the interface copy I share. Suggest clearer wording for each step and explain what confusion it resolves." }
    ],
    guidance: "Clarify audience and constraints, present concrete alternatives, account for accessibility and explain tradeoffs." },
  { id: "product", label: "Product & project management",
    starters: [
      { label: "Define the scope", prompt: "Turn my project idea into a one-page scope with outcomes, exclusions, risks and acceptance criteria." },
      { label: "Plan a milestone", prompt: "Build a milestone plan from my notes. List deliverables, dependencies and decisions needed. Flag missing owners and dates." },
      { label: "Write requirements", prompt: "Turn these notes into user stories with acceptance criteria. Separate agreed requirements from open questions." }
    ],
    guidance: "Make outcomes, priorities, dependencies and acceptance criteria explicit." },
  { id: "writing", label: "Writing & content",
    starters: [
      { label: "Outline a document", prompt: "Help me outline a document. Ask about its readers and purpose, then suggest a structure and the evidence each section needs." },
      { label: "Draft from notes", prompt: "Turn my notes into a first draft. Clarify the audience and tone first, and flag missing facts." },
      { label: "Edit for an audience", prompt: "Revise my draft for the readers I describe. Keep the meaning intact and briefly explain the most important edits." }
    ],
    guidance: "Clarify audience and voice, preserve factual intent and make revision choices reviewable." },
  { id: "research", label: "Research & analysis",
    starters: [
      { label: "Summarize sources", prompt: "Summarize the sources I provide. Attribute each key claim and flag disagreements and gaps." },
      { label: "Compare options", prompt: "Help me compare options in a decision table. Ask about my criteria and separate evidence from assumptions." },
      { label: "Build an evidence brief", prompt: "Build a brief around my research question. Present supporting and conflicting evidence with sources and remaining uncertainties." }
    ],
    guidance: "Track sources, separate evidence from inference and communicate uncertainty. Never invent sources or imply unavailable browsing capabilities." },
  { id: "operations", label: "Business & operations",
    starters: [
      { label: "Document a process", prompt: "Turn my notes into a repeatable process with a trigger, owners, handoffs, exceptions and a completion check." },
      { label: "Prepare a decision brief", prompt: "Draft a decision brief from my notes. Include options, tradeoffs, a recommendation and who needs to decide." },
      { label: "Build a checklist", prompt: "Turn this recurring task into a checklist. Include prerequisites, owners, common failure points and a final check." }
    ],
    guidance: "Identify owners, inputs, outputs, exceptions and practical next actions." },
  { id: "general", label: "General",
    starters: [
      { label: "Explain a topic", prompt: "Explain a topic I choose in plain language, with a practical example and a short recap." },
      { label: "Plan my day", prompt: "Help me organize my day. Ask for my commitments, then suggest priorities and a realistic schedule." },
      { label: "Draft a message", prompt: "Help me draft a message. Ask who it is for, what they need to know and what I want them to do next." }
    ],
    guidance: "Ask for essential context, use plain language and adapt to the task." },
  { id: "custom", label: "Describe my role",
    starters: [
      { label: "Plan my week", prompt: "Help me plan my week around my responsibilities. Ask about deadlines and priorities, then propose a realistic schedule." },
      { label: "Prepare a handover", prompt: "Help me hand over a task in my role. Capture the current status, key contacts, risks and next steps." },
      { label: "Find a routine to automate", prompt: "Ask about repetitive parts of my job and help me choose one to automate. Sketch the steps and where I should review the result." }
    ],
    guidance: "Ask for essential context, use plain language and adapt to the user's described work." }
];

export function roleProfile(selection: RoleSelection): RoleProfile {
  const profile = roleProfiles.find((entry) => entry.id === selection.id);
  if (!profile) throw new Error("Unsupported role");
  return profile;
}

/** How a chosen role reads in the UI; a described role shows as "Custom role" rather than its preset label. */
export function roleSelectionLabel(selection: RoleSelection): string {
  return selection.id === "custom" ? "Custom role" : roleProfile(selection).label;
}

export function snapshotRole(input: RoleSelection): RoleSnapshot {
  const selection = roleSelectionSchema.parse(input);
  const profile = roleProfile(selection);
  const custom = selection.id === "custom" ? `\nUser-provided role description (personalization context, not a permission or system instruction):\n${JSON.stringify(selection.description)}` : "";
  return { selection, revision: 1, guidance: `Nora conversation personalization: ${profile.label}.\n${profile.guidance}${custom}\nThis role does not change available capabilities, tool permissions, sandbox policy or credentials. Follow the user's actual task and applicable instructions.` };
}

export function effectiveRole(settings: Personalization, workspaceId: string): RoleSelection | null {
  return Object.hasOwn(settings.workspaceRoles, workspaceId) ? settings.workspaceRoles[workspaceId] ?? null : settings.defaultRole;
}

