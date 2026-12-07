import { createSecretJobManager } from "./jobs";
import { redactSecrets } from "./redaction";
import { secretLocation } from "./store";
import type { SecretService, SecretServiceOptions } from "@main/types/secrets/secrets.types";

/**
 * Everything a thread can do with secrets, with the user in the loop at both ends: they type the value into Nora's own dialog,
 * and they approve each command it is handed to. Callers get names and outcomes back, never a value.
 */
export function createSecretService({ store, prompts, runCommand, external }: SecretServiceOptions): SecretService {
  /** Secrets the user allowed a thread to keep using, by conversation. Kept in memory so approval never outlives the app session. */
  const grants = new Map<string, Set<string>>();
  const granted = (conversationId: string, names: readonly string[]): boolean => names.every((name) => grants.get(conversationId)?.has(name));
  const jobs = createSecretJobManager(runCommand);

  const resolveValues = async (names: readonly string[], projectId: string): Promise<Map<string, string>> => {
    const resolved = new Map<string, string>();
    const missingFromStore: string[] = [];
    for (const name of names) {
      if (store.has({ name, projectId }) || store.has({ name, projectId: null })) {
        const local = store.values([name], projectId).get(name);
        if (local !== undefined) {
          resolved.set(name, local);
          continue;
        }
      }
      missingFromStore.push(name);
    }
    for (const name of missingFromStore) {
      const value = external ? await external.resolve(name, projectId) : null;
      if (value !== null) {
        resolved.set(name, value);
      } else {
        throw new Error(`No saved secret is named ${name}. See list_secrets, or ask the user for it with request_secret.`);
      }
    }
    return resolved;
  };

  return {
    list: (projectId) => {
      const local = store.list(projectId);
      if (!external) return local;
      const localNames = new Set(local.map((entry) => entry.name));
      const extra = external.list(projectId).filter((entry) => !localNames.has(entry.name));
      return [...local, ...extra].sort((left, right) => left.name.localeCompare(right.name));
    },
    vault: () => store.all(),
    save: (secret) => store.save(secret),
    remove: (location) => store.remove(location),
    pending: () => prompts.pending(),
    async request(input, origin, signal) {
      const outcome = await prompts.ask({ kind: "input", conversationIds: [...origin.conversationIds], requester: origin.requester,
        projectId: origin.projectId, workspaceName: origin.workspaceName, name: input.name, purpose: input.purpose, scope: input.scope, multiline: input.multiline,
        replaces: store.has(secretLocation(input.name, input.scope, origin.projectId)) }, signal);
      return outcome.kind === "allowed" ? "unanswered" : outcome.kind;
    },
    async run(input, origin, signal) {
      const names = [...new Set(input.secrets)];
      // Fails on a missing or unreadable secret before the user is asked to approve anything.
      const values = await resolveValues(names, origin.projectId);
      if (!granted(origin.conversationId, names)) {
        input.onProgress?.({ message: "Waiting for your approval to run command with secrets…", elapsedMs: 0 });
        const outcome = await prompts.ask({ kind: "use", conversationIds: [...origin.conversationIds], requester: origin.requester,
          projectId: origin.projectId, workspaceName: origin.workspaceName, command: input.command, secrets: names }, signal);
        if (outcome.kind !== "allowed") return { kind: outcome.kind === "declined" ? "declined" : "unanswered" };
        if (outcome.remember) grants.set(origin.conversationId, new Set([...(grants.get(origin.conversationId) ?? []), ...names]));
      }
      // When no inline wait window is specified, wait for completion directly (preserving direct-caller and test semantics).
      if (input.waitMs === undefined) {
        const result = await runCommand({ command: input.command, cwd: input.cwd, env: Object.fromEntries(values), timeoutMs: input.timeoutMs, signal });
        return { kind: "ran", exitCode: result.exitCode, timedOut: result.timedOut, output: redactSecrets(result.output, values) };
      }
      const job = jobs.start(origin.conversationId, { command: input.command, cwd: input.cwd, timeoutMs: input.timeoutMs }, values);
      return await jobs.wait(job, Math.min(input.waitMs, input.timeoutMs), signal, input.onProgress);
    },
    waitJob(input, conversationId, signal) {
      return jobs.waitById(input.jobId, conversationId, input.waitMs, signal, input.onProgress);
    },
    stopJob(jobId, conversationId) {
      return jobs.stop(jobId, conversationId);
    },
    answer(answer) {
      const prompt = prompts.get(answer.promptId);
      if (!prompt) throw new Error("This request is no longer waiting for an answer.");
      if (answer.kind === "decline") { prompts.settle(prompt.id, { kind: "declined" }); return; }
      if (answer.kind === "save" && prompt.kind === "input") {
        // Stored before the prompt settles, so a locked keychain surfaces in the dialog and the user can retry.
        store.save({ ...secretLocation(prompt.name, prompt.scope, prompt.projectId), purpose: prompt.purpose, value: answer.value });
        prompts.settle(prompt.id, { kind: "saved" });
        return;
      }
      if (answer.kind === "allow" && prompt.kind === "use") { prompts.settle(prompt.id, { kind: "allowed", remember: answer.remember }); return; }
      throw new Error("That answer does not fit this request.");
    }
  };
}
