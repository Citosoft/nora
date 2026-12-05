import type { ComputerUseInstallProgress, ComputerUseStatus, DesktopPermissionsStatus, DesktopWindowInfo } from "@shared/types/computer-use/computerUse.types";
import type { NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type {
  ComputerUseClickInput,
  ComputerUseKeyInput,
  ComputerUseScrollInput,
  ComputerUseService,
  ComputerUseServiceOptions,
  ComputerUseTypeInput,
  ComputerUseWindowStateOptions,
  ComputerUseWindowStateResult
} from "@main/types/computer-use/driver.types";
import { installCuaDriver } from "./installCuaDriver";

const IDLE_INSTALL_PROGRESS: ComputerUseInstallProgress = { phase: "idle", message: "" };

/**
 * Coordinates OS desktop computer-use opt-in policy, per-window authorization prompts, and driver calls.
 * Every window inspection or input action requires explicit user approval for that window before reaching the driver.
 */
export function createComputerUseService(options: ComputerUseServiceOptions): ComputerUseService {
  const { getSettings, driver, authStore, prompts, conversationIdsFor, onStatusChanged } = options;
  const runInstallDriver = options.installDriver ?? ((onProgress) => installCuaDriver({ onProgress }));
  let installProgress: ComputerUseInstallProgress = IDLE_INSTALL_PROGRESS;
  let cachedPermissions: DesktopPermissionsStatus = { accessibility: "unknown", screenRecording: "unknown" };
  let activeInstallPromise: Promise<ComputerUseStatus> | null = null;

  function assertAllowedForContext(context: NoraToolContext): void {
    const settings = getSettings();
    if (!settings.enabled) {
      throw new Error("OS Desktop Computer Use is turned off. Ask the user to enable it in Settings → Computer Use.");
    }
    if (context.conversation.workspace.access === "read") {
      throw new Error("Read-only threads cannot use OS Desktop Computer Use.");
    }
    if (context.audience === "worker") {
      throw new Error("Worker threads cannot use OS Desktop Computer Use directly.");
    }
    if (context.audience === "bot" && !settings.allowBots) {
      throw new Error("OS Desktop Computer Use is disabled for bots. Ask the user to enable bot access in Settings → Computer Use.");
    }
  }

  function buildStatusSync(permissions: DesktopPermissionsStatus, progressOverride?: ComputerUseInstallProgress): ComputerUseStatus {
    const settings = getSettings();
    const driverPath = driver.resolvedBinaryPath();
    const driverAvailable = driverPath !== null;
    return {
      enabled: settings.enabled,
      allowBots: settings.allowBots,
      driverAvailable,
      driverPath,
      ...(!driverAvailable ? { driverError: "cua-driver is not installed yet. Click Install cua-driver below or set a custom binary path." } : {}),
      installProgress: progressOverride ?? installProgress,
      permissions,
      authorizedWindows: authStore.listGrants(),
      pendingPrompts: prompts.pending()
    };
  }

  async function buildStatus(): Promise<ComputerUseStatus> {
    cachedPermissions = await driver.checkPermissions();
    return buildStatusSync(cachedPermissions);
  }

  async function emitStatus(): Promise<ComputerUseStatus> {
    const status = await buildStatus();
    onStatusChanged?.(status);
    return status;
  }

  async function ensureWindowAuthorized(
    windowId: string,
    action: string,
    context: NoraToolContext,
    signal: AbortSignal
  ): Promise<void> {
    assertAllowedForContext(context);
    if (authStore.isAuthorized(windowId, context.conversation.id)) {
      return;
    }
    const windows = await driver.listWindows().catch(() => [] as DesktopWindowInfo[]);
    const target = windows.find((win) => win.id === windowId);
    const appName = target?.appName ?? "Desktop Window";
    const windowTitle = target?.title ?? windowId;

    const outcome = await prompts.ask(
      {
        conversationIds: conversationIdsFor(context),
        windowId,
        appName,
        windowTitle,
        action
      },
      signal
    );

    if (outcome.kind === "allow-thread") {
      authStore.grant({
        windowId,
        appName,
        windowTitle,
        scope: "thread",
        conversationId: context.conversation.id
      });
      await emitStatus();
      return;
    }

    if (outcome.kind === "allow-session") {
      authStore.grant({
        windowId,
        appName,
        windowTitle,
        scope: "session"
      });
      await emitStatus();
      return;
    }

    if (outcome.kind === "declined") {
      throw new Error(`The user declined Computer Use access to "${appName}" (${windowTitle || windowId}).`);
    }
    throw new Error(`Computer Use authorization for "${appName}" (${windowTitle || windowId}) timed out or was cancelled.`);
  }

  return {
    getStatus: buildStatus,

    async installDriver() {
      if (activeInstallPromise) {
        return activeInstallPromise;
      }
      const run = (async (): Promise<ComputerUseStatus> => {
        try {
          await driver.close().catch(() => undefined);
          await runInstallDriver((progress) => {
            installProgress = progress;
            onStatusChanged?.(buildStatusSync(cachedPermissions, progress));
          });
          return await emitStatus();
        } catch (cause) {
          const message = cause instanceof Error && cause.message ? cause.message : "Failed to install cua-driver.";
          installProgress = { phase: "error", message, error: message };
          return await emitStatus();
        } finally {
          activeInstallPromise = null;
        }
      })();
      activeInstallPromise = run;
      return run;
    },

    pendingPrompts: () => prompts.pending(),

    async answerPrompt(answer) {
      if (answer.kind === "allow-thread") prompts.settle(answer.promptId, { kind: "allow-thread" });
      else if (answer.kind === "allow-session") prompts.settle(answer.promptId, { kind: "allow-session" });
      else prompts.settle(answer.promptId, { kind: "declined" });
      return emitStatus();
    },

    async revokeWindow(windowId) {
      authStore.revokeWindow(windowId);
      return emitStatus();
    },

    async revokeAllWindows() {
      authStore.revokeAll();
      return emitStatus();
    },

    async listWindows(context) {
      assertAllowedForContext(context);
      return driver.listWindows();
    },

    async getWindowState(
      windowId: string,
      stateOptions: ComputerUseWindowStateOptions,
      context: NoraToolContext,
      signal: AbortSignal
    ): Promise<ComputerUseWindowStateResult> {
      await ensureWindowAuthorized(windowId, "inspect window state", context, signal);
      return driver.getWindowState(windowId, stateOptions);
    },

    async click(input: ComputerUseClickInput, context: NoraToolContext, signal: AbortSignal): Promise<string> {
      await ensureWindowAuthorized(input.windowId, "click in window", context, signal);
      return driver.click(input);
    },

    async typeText(input: ComputerUseTypeInput, context: NoraToolContext, signal: AbortSignal): Promise<string> {
      await ensureWindowAuthorized(input.windowId, "type text into window", context, signal);
      return driver.typeText(input);
    },

    async pressKey(input: ComputerUseKeyInput, context: NoraToolContext, signal: AbortSignal): Promise<string> {
      await ensureWindowAuthorized(input.windowId, `press key "${input.key}"`, context, signal);
      return driver.pressKey(input);
    },

    async scroll(input: ComputerUseScrollInput, context: NoraToolContext, signal: AbortSignal): Promise<string> {
      await ensureWindowAuthorized(input.windowId, "scroll window", context, signal);
      return driver.scroll(input);
    },

    close: () => driver.close()
  };
}
