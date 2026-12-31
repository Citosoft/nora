import type { AccountSession } from "@main/types/account/session.types";
import { createClerkNativeClient } from "./clerkClient";
import { mintSessionToken } from "./sessionToken";
import { createClerkBridge } from "@clerk/electron";
// Importing Clerk storage requires its optional electron-store peer at runtime.
import { storage } from "@clerk/electron/storage";
import { app, protocol, shell } from "electron";
import { join, resolve } from "node:path";
import { ACCOUNT_CHANNELS } from "@shared/account/contracts";
import type { AccountState } from "@shared/types/account/account.types";
import type { AccountRuntime, AccountRuntimeOptions } from "@main/types/account/runtime.types";
import { clerkFrontendHost, readAccountConfig } from "./config";
import { accountOrigin, resolveAccountScheme } from "./assets";
import { isBlockedHostedFrameNavigation } from "@main/helpers/hostedFrameNavigation";
import { registerAccountProtocol } from "./protocol";
import { restoreStorage } from "./restoreStorage";
import { createClerkSyncClient } from "@main/settings-sync/clerkClient";

/** Clerk keeps tokens in main; its dialogs render inside the trusted workspace window. */
export function createAccountRuntime(options: AccountRuntimeOptions): AccountRuntime {
  const config = readAccountConfig(options.configPath);
  const host = clerkFrontendHost(config.publishableKey);
  const scheme = options.scheme ?? resolveAccountScheme(app.isPackaged);
  const origin = accountOrigin(scheme);
  let state: AccountState = !config.publishableKey ? { status: "unconfigured" }
    : host ? { status: "loading" } : { status: "error", message: "Account sign-in is unavailable." };
  let migration: Promise<void> | null = null;
  let activeSession: AccountSession | null = null;
  const tokens = storage({ name: "nora-account-tokens" });
  const clientOptions = { host: host ?? "", tokens, fetch, session: () => activeSession };
  const native = createClerkNativeClient(clientOptions);
  const cloud = createClerkSyncClient(clientOptions, native);
  const registerProtocolClient = (): void => {
    if (process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient(scheme, process.execPath, [resolve(process.argv[1])]);
    else app.setAsDefaultProtocolClient(scheme);
  };
  const clerk = host && app.hasSingleInstanceLock() ? createClerkBridge({ storage: tokens,
    renderer: { scheme, host: "renderer" }, manageSingleInstanceLock: false, userAgent: `Nora/${app.getVersion()}` }) : null;
  if (!clerk) protocol.registerSchemesAsPrivileged([{ scheme,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
  return {
    initialize() {
      if (host) registerProtocolClient();
      registerAccountProtocol(options.rendererDirectory, host, options.hostedFrames, scheme);
    },
    async load(window) {
      window.webContents.on("will-navigate", (event) => event.preventDefault());
      window.webContents.on("will-redirect", (event) => { if (event.isMainFrame) event.preventDefault(); });
      window.webContents.on("will-frame-navigate", (event) => {
        if (!event.isMainFrame && isBlockedHostedFrameNavigation(event.frame?.url ?? "", event.url, scheme)) event.preventDefault();
      });
      window.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith("https://")) void shell.openExternal(url);
        return { action: "deny" };
      });
      migration ??= restoreStorage(options.rendererDirectory, join(app.getPath("userData"), "renderer-storage-migrated"), origin).catch((error: unknown) => { migration = null; throw error; });
      await migration;
      if (!window.isDestroyed()) await window.loadURL(`${origin}/`);
    },
    open(action) {
      if (!host) throw new Error("Account sign-in is unavailable.");
      registerProtocolClient();
      const window = options.mainWindow();
      if (window && !window.isDestroyed()) window.webContents.send(ACCOUNT_CHANNELS.open, action);
    },
    state: () => state, config: () => ({ publishableKey: host ? config.publishableKey : "" }),
    cloud, session: () => activeSession,
    sessionToken: (expected, signal) => mintSessionToken(native, expected, signal),
    publish(next, sessionId) {
      const before = activeSession;
      if (next.status === "signed-in" && sessionId) activeSession = { userId: next.user.id, sessionId };
      else if (next.status === "signed-out" || next.status === "unconfigured" || (next.status === "signed-in" && activeSession?.userId !== next.user.id)) activeSession = null;
      state = next;
      if (before?.userId !== activeSession?.userId || before?.sessionId !== activeSession?.sessionId) options.onSessionChanged();
      const window = options.mainWindow();
      if (window && !window.isDestroyed()) window.webContents.send(ACCOUNT_CHANNELS.changed, state);
    },
    isAccountSender(event) {
      const window = options.mainWindow();
      return !!window && !window.isDestroyed() && event.sender.id === window.webContents.id
        && event.senderFrame === window.webContents.mainFrame && event.senderFrame.url.startsWith(`${origin}/`);
    },
    dispose() { clerk?.cleanup(); }
  };
}
