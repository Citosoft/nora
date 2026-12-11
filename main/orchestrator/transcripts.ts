import type { AgentContextEntry, AgentSession } from "@shared/appTypes";
import fs from "node:fs/promises";
import path from "node:path";
import type { TranscriptHelperDeps, TranscriptHelpers } from "../types/orchestratorTranscript.types";
import {
  appendAgentContextEntries,
  clearAgentContextArtifacts,
  ensureAgentContextArtifacts,
  readAgentContextEntries,
  writeAgentContextBundle
} from "./agentContextArtifacts";
import {
  readMergedAgentContextEntries,
  readMergedAgentContextMarkdown
} from "./harness-context/contextRepository";

export function createTranscriptHelpers(deps: TranscriptHelperDeps): TranscriptHelpers {
  const ensuredDirs = new Set<string>();
  const pendingTerminalChunks = new Map<string, { agent: AgentSession; chunks: string[] }>();
  const flushTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const TERMINAL_TRANSCRIPT_FLUSH_MS = 150;

  async function ensureDir(dirPath: string): Promise<void> {
    if (ensuredDirs.has(dirPath)) {
      return;
    }
    await fs.mkdir(dirPath, { recursive: true });
    ensuredDirs.add(dirPath);
  }

  function flushPendingTerminalChunks(agentId: string): void {
    const timer = flushTimers.get(agentId);
    if (timer !== undefined) {
      clearTimeout(timer);
      flushTimers.delete(agentId);
    }
    const pending = pendingTerminalChunks.get(agentId);
    if (!pending || pending.chunks.length === 0) {
      pendingTerminalChunks.delete(agentId);
      return;
    }
    const { agent, chunks } = pending;
    pendingTerminalChunks.delete(agentId);
    const payload = chunks.join("");
    const prior = deps.getWriteChain(agentId) || Promise.resolve();
    const next = prior
      .catch(() => {
        // keep the chain alive after a failed write
      })
      .then(async () => {
        try {
          await Promise.all([
            ensureDir(path.dirname(agent.contextFilePath)),
            ensureDir(path.dirname(agent.terminalStreamPath))
          ]);
          await fs.appendFile(agent.terminalStreamPath, payload, "utf8");
        } catch {
          ensuredDirs.delete(path.dirname(agent.contextFilePath));
          ensuredDirs.delete(path.dirname(agent.terminalStreamPath));
        }
      });
    deps.setWriteChain(agentId, next);
  }

  async function readTerminalStream(terminalStreamPath: string): Promise<string> {
    for (const [agentId, pending] of pendingTerminalChunks.entries()) {
      if (pending.agent.terminalStreamPath === terminalStreamPath) {
        flushPendingTerminalChunks(agentId);
        await deps.getWriteChain(agentId)?.catch(() => undefined);
      }
    }
    try {
      return await fs.readFile(terminalStreamPath, "utf8");
    } catch {
      return "";
    }
  }

  async function readContextFile(contextFilePath: string): Promise<string> {
    const agent = deps.findAgentByContextFilePath(contextFilePath);
    if (!agent) {
      try {
        return await fs.readFile(contextFilePath, "utf8");
      } catch {
        return "";
      }
    }

    return readMergedAgentContextMarkdown(agent);
  }

  async function readContextEntries(contextFilePath: string): Promise<AgentContextEntry[]> {
    const agent = deps.findAgentByContextFilePath(contextFilePath);
    if (!agent) {
      return readAgentContextEntries(contextFilePath);
    }

    return readMergedAgentContextEntries(agent);
  }

  async function initializeAgentContextFiles(agent: AgentSession): Promise<void> {
    try {
      await ensureAgentContextArtifacts(agent);
    } catch {
      // ignore context file initialization failures
    }
  }

  async function appendContextEntries(agent: AgentSession, entries: AgentContextEntry[]): Promise<void> {
    const prior = deps.getWriteChain(agent.id) || Promise.resolve();
    const next = prior
      .catch(() => {
        // keep the chain alive after a failed write
      })
      .then(async () => {
        try {
          await appendAgentContextEntries(agent.contextFilePath, entries);
        } catch {
          // ignore append failures
        }
      });
    deps.setWriteChain(agent.id, next);
    await next;
  }

  async function writeContextBundle(agent: AgentSession, bundleId: string, content: string): Promise<string> {
    return writeAgentContextBundle(agent.contextFilePath, bundleId, content);
  }

  function appendAgentTerminalChunk(agent: AgentSession, chunk: string): void {
    if (!chunk) {
      return;
    }
    const existing = pendingTerminalChunks.get(agent.id);
    if (existing) {
      existing.chunks.push(chunk);
    } else {
      pendingTerminalChunks.set(agent.id, { agent, chunks: [chunk] });
    }
    if (!flushTimers.has(agent.id)) {
      const timer = setTimeout(() => {
        flushPendingTerminalChunks(agent.id);
      }, TERMINAL_TRANSCRIPT_FLUSH_MS);
      timer.unref?.();
      flushTimers.set(agent.id, timer);
    }
  }

  async function clearAgentContext(agent: AgentSession): Promise<void> {
    flushPendingTerminalChunks(agent.id);
    const prior = deps.getWriteChain(agent.id) || Promise.resolve();
    const next = prior
      .catch(() => {
        // keep the chain alive after a failed write
      })
      .then(async () => {
        try {
          await clearAgentContextArtifacts(agent);
        } catch {
          // ignore clear failures
        }
      });
    deps.setWriteChain(agent.id, next);
    await next;
  }

  async function resetAgentTranscript(agent: AgentSession): Promise<void> {
    const timer = flushTimers.get(agent.id);
    if (timer !== undefined) {
      clearTimeout(timer);
      flushTimers.delete(agent.id);
    }
    pendingTerminalChunks.delete(agent.id);
    const prior = deps.getWriteChain(agent.id) || Promise.resolve();
    const next = prior
      .catch(() => {
        // keep the chain alive after a failed write
      })
      .then(async () => {
        try {
          await ensureDir(path.dirname(agent.terminalStreamPath));
          await fs.writeFile(agent.terminalStreamPath, "", "utf8");
        } catch {
          // ignore transcript reset failures
        }
      });
    deps.setWriteChain(agent.id, next);
    await next;
  }

  return {
    readTerminalStream,
    readContextFile,
    readContextEntries,
    initializeAgentContextFiles,
    appendContextEntries,
    writeContextBundle,
    appendAgentTerminalChunk,
    clearAgentContext,
    resetAgentTranscript
  };
}
