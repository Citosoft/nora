import type { WorkflowTemplate } from "@shared/types/workflows/workflowTemplate.types";

/** Templates for people who build software and interfaces. */
export const DEVELOPER_TEMPLATES: readonly WorkflowTemplate[] = [
  { id: "implement-and-review", title: "Implement and review", glyph: "code", roles: ["developer"],
    goalHint: "Describe the change, such as \"Add a dark mode toggle to Settings\", and mention any files or constraints.",
    summary: "One agent builds the change, another reviews it, and you sign off before it lands.",
    steps: [
      { kind: "writer", name: "Implement", instructions: "Implement the change described in the goal. Follow the existing conventions, add or update tests, and run them before reporting." },
      { kind: "reviewer", name: "Code review", instructions: "Review the implementation for correctness, missed edge cases, and test gaps. Approve only if it is ready to merge; otherwise list exactly what must change." },
      { kind: "approval", name: "Your sign-off", instructions: "The change was implemented and reviewed. Approve to finish, or reject to send it back for another pass." }
    ] },
  { id: "bug-fix", title: "Reproduce and fix a bug", glyph: "bug", roles: ["developer"],
    goalHint: "What is going wrong? Include the steps to reproduce it and what you expected to happen.",
    summary: "Reproduce the bug with a failing test, fix it, and have the fix verified independently.",
    steps: [
      { kind: "writer", name: "Reproduce", instructions: "Find the cause of the reported bug. Write a test that fails because of it and confirm that it fails for the right reason." },
      { kind: "writer", name: "Fix", instructions: "Make the smallest change that fixes the cause, so the new test passes without weakening any existing test." },
      { kind: "reviewer", name: "Verify", instructions: "Run the full relevant test suite and check that the fix addresses the root cause rather than the symptom. Approve only when it does." }
    ] },
  { id: "dependency-upgrade", title: "Upgrade a dependency", glyph: "inbox", roles: ["developer"],
    goalHint: "Which package, and to which version? For example \"Upgrade vitest to the latest major\".",
    summary: "Upgrade a package, repair what breaks, and review the diff for risky changes.",
    steps: [
      { kind: "writer", name: "Upgrade", instructions: "Upgrade the dependency named in the goal. Read its changelog for breaking changes and update the code that uses the changed APIs." },
      { kind: "writer", name: "Fix and test", instructions: "Run the type checks and tests. Fix every failure the upgrade caused and report anything you could not resolve." },
      { kind: "reviewer", name: "Review the diff", instructions: "Review the full diff for behaviour changes, new transitive risks, and anything unrelated to the upgrade. Approve only if it is safe to merge." }
    ] },
  { id: "interface-from-brief", title: "Build an interface from a brief", glyph: "palette", roles: ["designer", "developer"],
    goalHint: "Describe the screen or component you want, who uses it, and anything it should match.",
    summary: "Build the screen from your brief, then critique it for accessibility and consistency.",
    steps: [
      { kind: "writer", name: "Build", instructions: "Build the interface described in the goal using the project's existing components and design tokens. Cover empty, loading, and error states." },
      { kind: "reviewer", name: "Design critique", instructions: "Critique the result for visual consistency, keyboard and screen reader access, and responsive behaviour. Approve only if it matches the brief; otherwise list the fixes." }
    ] },
  { id: "accessibility-audit", title: "Audit accessibility", glyph: "search", roles: ["designer", "developer"],
    goalHint: "Which screen or area should be checked? For example \"The Settings dialog\".",
    summary: "Find accessibility problems in an area of the app and fix the ones that are clear-cut.",
    steps: [
      { kind: "writer", name: "Audit", instructions: "Inspect the area named in the goal for missing labels, focus problems, poor contrast, and keyboard traps. List each problem with its location." },
      { kind: "writer", name: "Fix", instructions: "Fix each clear-cut problem from the audit. Leave design decisions alone and list them for the reviewer." },
      { kind: "reviewer", name: "Check", instructions: "Confirm each fix works and that nothing regressed. Approve only when the clear-cut problems are resolved." }
    ] }
];
