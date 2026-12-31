import { createClaudeExternalSessions } from "@main/providers/claude/externalSessions";
import { randomUUID } from "node:crypto";
import { AcpAdapter } from "@main/providers/acp/adapter";
import { createClaudeSignIn } from "@main/providers/claude/signIn";
import { createClaudeAccount } from "@main/providers/claude/account";
import { ClaudeAdapter } from "@main/providers/claude/adapter";
import { createClaudeDiscovery } from "@main/providers/claude/discovery";
import { createClaudeMcp, createClaudeMcpLoginRunner } from "@main/providers/claude/mcp";
import { createClaudeAccountConnectorDirectory, listClaudeMcpStatuses } from "@main/providers/claude/accountConnectors";
import { createClaudeMcpAppReader } from "@main/providers/claude/mcpApps";
import { createClaudeSkills } from "@main/providers/claude/skills";
import { createClaudeOpener } from "@main/providers/claude/sdkBridge";
import { createClaudeContextReader, createClaudeContextWindowReader } from "@main/providers/claude/contextReader";
import { CodexAdapter } from "@main/providers/codex/adapter";
import type { NativeInstance } from "@main/types/execution/localHost.types";
import type { ExecutionProvider } from "@main/types/execution/provider.types";
import type { ProviderFactoryDependencies } from "@main/types/execution/providerFactory.types";
import { DEFAULT_THREAD_PREFERENCES } from "@shared/personalization/threads";

/** Builds the adapter for a discovered runtime; constructing one does not start its process. */
export function createExecutionProvider(instance: NativeInstance, { now, preferences, toolOutputDirectory, runContext, attachments }: ProviderFactoryDependencies): ExecutionProvider {
  const compactToolOutput = () => (preferences?.() ?? DEFAULT_THREAD_PREFERENCES).toolOutputBudget === "compact";
  switch (instance.kind) {
    case "codex": return new CodexAdapter({ ...instance.options, now, compactToolOutput, runContext, attachments });
    case "claude": {
      const accountConnectors = createClaudeAccountConnectorDirectory(listClaudeMcpStatuses(instance.runtime));
      return new ClaudeAdapter({ instanceId: instance.instanceId, policies: instance.policies, accountConnectors,
      autoCompactTokens: () => preferences?.().claudeAutoCompactTokens ?? null,
      promptSuggestions: () => (preferences?.() ?? DEFAULT_THREAD_PREFERENCES).promptSuggestions,
      externalSessions: createClaudeExternalSessions(instance.instanceId), open: createClaudeOpener(instance.runtime, { directory: toolOutputDirectory, enabled: compactToolOutput }), discover: createClaudeDiscovery(instance.runtime), mcp: createClaudeMcp(instance.runtime, createClaudeMcpLoginRunner(instance.runtime), accountConnectors), readMcpAppResource: createClaudeMcpAppReader(instance.runtime), skills: createClaudeSkills(instance.runtime),
      account: createClaudeAccount(instance.runtime), signIn: createClaudeSignIn(instance.runtime), readContext: createClaudeContextReader(createClaudeContextWindowReader(instance.runtime)),
      now, nextId: randomUUID, runContext, attachments });
    }
    case "acp": return new AcpAdapter({ ...instance.options, now, runContext, attachments });
  }
}
