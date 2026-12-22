import type { ProviderUsageResponse } from "@shared/types/remote-access/runtimeApi.types";

export const demoProviderUsage = (fetchedAt: string): ProviderUsageResponse => ({
  providers: [
    { kind: "claude", label: "Claude (demo)", status: "available", notice: null, fetchedAt,
      windows: [
        { id: "session", period: "session", label: "Session", percentLeft: 58, resetsLabel: "16:30" },
        { id: "weekly", period: "weekly", label: "Weekly", percentLeft: 21, resetsLabel: "Fri 09:00" }
      ],
      details: [{ label: "Plan", value: "Max" }, { label: "Credits", value: "$12.40 of $50.00 used" }] },
    { kind: "codex", label: "Codex (demo)", status: "available", notice: null, fetchedAt,
      windows: [{ id: "weekly", period: "weekly", label: "Weekly", percentLeft: 6, resetsLabel: "Tomorrow 08:00" }],
      details: [{ label: "Plan", value: "Pro" }] },
    { kind: "cursor", label: "Cursor (demo)", status: "unavailable", notice: "Sign in to the Cursor desktop app to see Cursor usage here.", fetchedAt, windows: [], details: [] }
  ]
});
