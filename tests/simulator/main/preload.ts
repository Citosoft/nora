import { contextBridge, ipcRenderer } from "electron";
import { createConversationBridge } from "@main/preload/createConversationBridge";
import { createSecretBridge } from "@main/preload/createSecretBridge";
import { createHtmlPreviewBridge } from "@main/preload/createHtmlPreviewBridge";
import { createSlashCommandsBridge } from "@main/preload/createSlashCommandsBridge";
import { nativeBootSchema } from "@shared/personalization/gateway";
import type { SimulatorBridge } from "../types/bridge.types";

const simulatedExtraDirectories = ["/simulated/shared-ui", "/simulated/api-service", "/simulated/infra-config"];
let simulatedDirectoryIndex = 0;

const bridge: SimulatorBridge = {
  async boot() { return nativeBootSchema.parse(await ipcRenderer.invoke("simulator:boot")); },
  conversations: createConversationBridge()
};
contextBridge.exposeInMainWorld("noraChatSimulator", bridge);

/** Secrets and slash commands use the production bridges; folder picker, connectors and external links are simulated locally. */
contextBridge.exposeInMainWorld("nora", {
  secrets: createSecretBridge(),
  slashCommands: createSlashCommandsBridge(),
  htmlPreviews: createHtmlPreviewBridge(),
  connectors: {
    async request() { return []; },
    onChanged() { return () => {}; },
    authPrompts: {
      async request() { return []; },
      onChanged() { return () => {}; }
    }
  },
  async chooseDirectory() {
    const path = simulatedExtraDirectories[simulatedDirectoryIndex % simulatedExtraDirectories.length];
    simulatedDirectoryIndex += 1;
    return { ok: true, canceled: false, path };
  },
  async openExternalUrl() {
    return { ok: true };
  }
});
