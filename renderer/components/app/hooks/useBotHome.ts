import { useCallback, useEffect, useState } from "react";
import type { BotHomeRequest } from "@shared/ipc/types/botHomeGateway.types";
import type { BotHomeSnapshot } from "@shared/types/bots/home.types";
import { botHomeClient } from "@/components/app/clients/botHomeClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { BotHomeState } from "@/components/app/types/botHome.types";

export function useBotHome(botId: string, workspaceId: string | null): BotHomeState {
  const [snapshot, setSnapshot] = useState<BotHomeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      const reply = await botHomeClient.request({ kind: "read", botId, workspaceId });
      setSnapshot(reply.snapshot);
      setError(null);
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not load bot files."));
    } finally {
      setLoading(false);
    }
  }, [botId, workspaceId]);

  useEffect(() => {
    setLoading(true);
    void load();
    return botHomeClient.onChanged((event) => {
      if (event.botId === botId) void load();
    });
  }, [botId, load]);

  const mutate = useCallback(async (request: BotHomeRequest, fallback: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const reply = await botHomeClient.request(request);
      setSnapshot(reply.snapshot);
      return true;
    } catch (cause) {
      setError(readIpcErrorMessage(cause, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    snapshot,
    loading,
    busy,
    error,
    refresh: load,
    writeFile: (file, content) => mutate({ kind: "write-file", botId, workspaceId, file, content }, "Could not save file."),
    deleteFile: (file) => mutate({ kind: "delete-file", botId, workspaceId, file }, "Could not delete file."),
    saveSkill: (skillId, content) => mutate({ kind: "save-skill", botId, workspaceId, skillId, content }, "Could not save skill."),
    deleteSkill: (skillId) => mutate({ kind: "delete-skill", botId, workspaceId, skillId }, "Could not delete skill."),
    async readDailyLog(date) {
      try {
        const reply = await botHomeClient.request({ kind: "read-daily-log", botId, workspaceId, date });
        setSnapshot(reply.snapshot);
        return reply.dailyLogContent ?? "";
      } catch (cause) {
        setError(readIpcErrorMessage(cause, "Could not read daily log."));
        return null;
      }
    },
    importKnowledge: (upload) => mutate({ kind: "import-knowledge", botId, workspaceId, ...upload }, `Could not add ${upload.fileName}.`),
    deleteKnowledge: (fileName) => mutate({ kind: "delete-knowledge", botId, workspaceId, fileName }, `Could not delete ${fileName}.`),
    async readKnowledge(fileName) {
      try {
        const reply = await botHomeClient.request({ kind: "read-knowledge", botId, workspaceId, fileName });
        setSnapshot(reply.snapshot);
        return reply.knowledgeContent ?? null;
      } catch (cause) {
        setError(readIpcErrorMessage(cause, `Could not read ${fileName}.`));
        return null;
      }
    },
    async openFolder(target) {
      try {
        await botHomeClient.request({ kind: "open-folder", botId, workspaceId, ...(target ? { target } : {}) });
      } catch (cause) {
        setError(readIpcErrorMessage(cause, "Could not open bot folder."));
      }
    }
  };
}
