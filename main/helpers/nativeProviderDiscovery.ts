import { managedExecutable } from "@main/providers/managed/runtime";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { AGENT_DEFINITIONS } from "@main/agentCatalog";
import { ACP_AGENT_LAUNCH } from "@main/providers/acp/agents";
import { findExecutableOnPath, findExistingPath, resolveExecutablePathCandidates } from "@main/processLookup";
import { ACP_PROVIDER_KINDS, DEFAULT_PROVIDER_INSTANCE, isAcpProviderKind } from "@shared/providers/providerKinds";
import type { NativeInstance } from "@main/types/execution/localHost.types";
import type { RuntimeTextTarget } from "@main/types/ai/textGeneration.types";
import type { NativeProviderDiscovery } from "@main/types/native-runtime/providerDiscovery.types";
import type { AgentExecutablePathCandidate } from "@main/types/internal.types";
import type { AiRuntimeTaskProvider } from "@shared/types/ai.types";
import type { AcpProviderKind, ProviderKind } from "@shared/types/provider/providerKind.types";
import type { ProviderProfileConfig } from "@shared/types/providers/providerInstances.types";

const isWindows = process.platform === "win32";

/** On Windows, CLI shims are usually `.cmd`/`.exe`; try those before the bare name. */
function platformAliases(aliases: readonly string[]): string[] {
  if (!isWindows) return [...aliases];
  return aliases.flatMap((alias) => /\.(exe|cmd|bat)$/i.test(alias) ? [alias] : [`${alias}.exe`, `${alias}.cmd`, alias]);
}

async function findExecutable(aliases: readonly string[], candidates: readonly AgentExecutablePathCandidate[] = []): Promise<string | null> {
  return await findExistingPath(resolveExecutablePathCandidates([...candidates])) ?? await findExecutableOnPath(platformAliases(aliases), isWindows);
}

async function findModelExecutable(kind: "codex" | "claude") {
  const definition = AGENT_DEFINITIONS.find((entry) => entry.id === kind);
  return await findExecutable(definition?.aliases ?? [kind], definition?.executablePathCandidates) ?? managedExecutable(kind);
}

function buildCodexDiscovery(instanceId: string, label: string, executable: string, environment: NodeJS.ProcessEnv): NativeProviderDiscovery {
  const instance: NativeInstance = {
    kind: "codex",
    options: {
      instanceId,
      executable,
      arguments: ["app-server", "--listen", "stdio://"],
      environment,
      policies: {
        "read-only": { approvalPolicy: "on-request", sandbox: "read-only" },
        "workspace-write": { approvalPolicy: "on-request", sandbox: "workspace-write" },
        "workspace-write-auto-review": { approvalPolicy: "on-request", sandbox: "workspace-write", approvalsReviewer: "auto_review" }
      }
    }
  };
  return { instance, provider: { kind: "codex", instanceId, label, reportsMcp: true } };
}

function buildClaudeDiscovery(instanceId: string, label: string, executable: string, environment: NodeJS.ProcessEnv): NativeProviderDiscovery {
  const instance: NativeInstance = {
    kind: "claude",
    instanceId,
    runtime: { executablePath: executable, environment },
    policies: { default: "default", auto: "auto", "accept-edits": "acceptEdits", plan: "plan" }
  };
  return { instance, provider: { kind: "claude", instanceId, label, reportsMcp: true } };
}

function buildAcpDiscovery(
  kind: AcpProviderKind,
  instanceId: string,
  label: string,
  executable: string,
  environment: NodeJS.ProcessEnv
): NativeProviderDiscovery {
  const launch = ACP_AGENT_LAUNCH[kind];
  return {
    instance: {
      kind: "acp",
      options: {
        kind,
        instanceId,
        label,
        executable,
        args: launch.args,
        environment: { ...environment, ...launch.env }
      }
    },
    provider: { kind, instanceId, label, reportsMcp: false }
  };
}

async function discoverAcpAgent(kind: AcpProviderKind, environment: NodeJS.ProcessEnv): Promise<{ discovery: NativeProviderDiscovery; executable: string; label: string } | null> {
  const definition = AGENT_DEFINITIONS.find((entry) => entry.id === kind);
  if (!definition) return null;
  const launch = ACP_AGENT_LAUNCH[kind];
  // Separate ACP adapters (e.g. `pi-acp`) are their own executables; otherwise the agent's CLI serves ACP itself.
  const executable = launch.executables
    ? await findExecutable(launch.executables)
    : await findExecutable(definition.aliases, definition.executablePathCandidates);
  if (!executable) return null;
  return { discovery: buildAcpDiscovery(kind, DEFAULT_PROVIDER_INSTANCE, definition.label, executable, environment), executable, label: definition.label };
}

function defaultProfileHomeEnvVar(kind: ProviderKind): "CLAUDE_CONFIG_DIR" | "CODEX_HOME" | null {
  if (kind === "claude") return "CLAUDE_CONFIG_DIR";
  if (kind === "codex") return "CODEX_HOME";
  return null;
}

async function resolveProfileProviderEnv(
  baseEnv: NodeJS.ProcessEnv,
  profile: ProviderProfileConfig,
  kind: ProviderKind,
  resolveSecret?: (name: string) => Promise<string | null>,
  instanceStateDir?: string
): Promise<NodeJS.ProcessEnv> {
  const env: NodeJS.ProcessEnv = { ...baseEnv, ...profile.env };
  const homeVar = defaultProfileHomeEnvVar(kind);
  if (homeVar && instanceStateDir && !profile.env[homeVar] && !profile.secretEnv?.[homeVar]) {
    const isolatedDir = join(instanceStateDir, profile.id, kind);
    mkdirSync(isolatedDir, { recursive: true });
    env[homeVar] = isolatedDir;
  }
  if (profile.secretEnv && resolveSecret) {
    for (const [envVar, secretName] of Object.entries(profile.secretEnv)) {
      try {
        const value = await resolveSecret(secretName);
        if (value !== null) env[envVar] = value;
      } catch (error) {
        console.warn(`Could not resolve secret "${secretName}" for provider profile ${profile.id}:`, error);
      }
    }
  }
  return env;
}

/** Resolves the installed executable and launch metadata for a background text generation runtime. */
export async function resolveRuntimeTextTarget(provider: AiRuntimeTaskProvider): Promise<RuntimeTextTarget | null> {
  if (provider === "codex" || provider === "claude") {
    const executable = await findModelExecutable(provider);
    if (!executable) return null;
    return { executable, label: provider === "codex" ? "Codex" : "Claude", args: [] };
  }
  const definition = AGENT_DEFINITIONS.find((entry) => entry.id === provider);
  if (!definition) return null;
  const launch = ACP_AGENT_LAUNCH[provider];
  const executable = launch.executables
    ? await findExecutable(launch.executables)
    : await findExecutable(definition.aliases, definition.executablePathCandidates);
  if (!executable) return null;
  return { executable, label: definition.label, args: launch.args, ...(launch.env ? { env: launch.env } : {}) };
}

/** Finds every installed runtime provider (Personal/"local") plus any user-configured global profiles. */
export async function discoverNativeProviders(
  environment: NodeJS.ProcessEnv,
  profiles: readonly ProviderProfileConfig[] = [],
  resolveSecret?: (name: string) => Promise<string | null>,
  instanceStateDir?: string
): Promise<NativeProviderDiscovery[]> {
  const [codex, claude, ...acp] = await Promise.all([
    findModelExecutable("codex"),
    findModelExecutable("claude"),
    ...ACP_PROVIDER_KINDS.map((kind) => discoverAcpAgent(kind, environment))
  ]);
  const installed = new Map<ProviderKind, { executable: string; label: string }>();
  const discovered: NativeProviderDiscovery[] = [];
  if (codex) {
    installed.set("codex", { executable: codex, label: "Codex" });
    discovered.push(buildCodexDiscovery(DEFAULT_PROVIDER_INSTANCE, "Codex", codex, environment));
  }
  if (claude) {
    installed.set("claude", { executable: claude, label: "Claude" });
    discovered.push(buildClaudeDiscovery(DEFAULT_PROVIDER_INSTANCE, "Claude", claude, environment));
  }
  for (const entry of acp) {
    if (!entry) continue;
    installed.set(entry.discovery.provider.kind, { executable: entry.executable, label: entry.label });
    discovered.push(entry.discovery);
  }
  const allInstalledKinds = [...installed.keys()];
  for (const profile of profiles) {
    const targetKinds = profile.providers.length > 0 ? profile.providers : allInstalledKinds;
    for (const kind of targetKinds) {
      const base = installed.get(kind);
      if (!base) continue;
      const profileEnv = await resolveProfileProviderEnv(environment, profile, kind, resolveSecret, instanceStateDir);
      if (kind === "codex") {
        discovered.push(buildCodexDiscovery(profile.id, base.label, base.executable, profileEnv));
      } else if (kind === "claude") {
        discovered.push(buildClaudeDiscovery(profile.id, base.label, base.executable, profileEnv));
      } else if (isAcpProviderKind(kind)) {
        discovered.push(buildAcpDiscovery(kind, profile.id, base.label, base.executable, profileEnv));
      }
    }
  }
  return discovered;
}
