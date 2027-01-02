import type { AddServerState } from "@/types/addServer.types";

type Installing = Extract<AddServerState, { status: "installing" }>;

const STEPS = [
  { id: "downloading", title: "Download Nora" },
  { id: "installing", title: "Install it" },
  { id: "starting", title: "Start it" },
  { id: "linking", title: "Connect it to your account" }
] as const;

/** Each step with how far it is. Until the server reports one, the first is taken to be under way. */
export function installSteps({ step }: Pick<Installing, "step">): { title: string; progress: "done" | "now" | "later" }[] {
  const now = Math.max(0, STEPS.findIndex(({ id }) => id === step));
  return STEPS.map(({ title }, index) => ({ title, progress: index < now ? "done" : index === now ? "now" : "later" }));
}
