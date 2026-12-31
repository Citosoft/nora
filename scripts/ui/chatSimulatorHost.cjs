const { app, ipcMain, protocol } = require('electron');
const { build } = require('esbuild');
const fs = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { createFixtureHost, removeDirectory } = require('./fixtureHost.cjs');

/** Must match SIMULATOR_APP_SCHEME in tests/simulator/main/host.ts; privileged schemes are registered before app ready. */
const WIDGET_SCHEME = 'nora-simulator';
if (!app.isReady()) protocol.registerSchemesAsPrivileged([{ scheme: WIDGET_SCHEME, privileges: { standard: true, secure: true } }]);

/** Packages that load native binaries relative to their own files, so they cannot be bundled. */
const NATIVE_PACKAGES = ['sharp'];

/**
 * Keeps native packages out of the bundle and points them at the repo's node_modules by absolute path,
 * because the bundle is written to a temp directory where bare requires would not resolve.
 */
function nativeModulesFromRoot(root) {
  const filter = new RegExp(`^(${NATIVE_PACKAGES.join('|')})$`);
  return {
    name: 'native-modules-from-root',
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter }, args => ({ path: require.resolve(args.path, { paths: [root] }), external: true }));
    },
  };
}

/** Separate process and temp database; production providers and credentials are never loaded. */
async function createChatSimulator(options = {}) {
  const root = resolve(__dirname, '../..');
  const directory = await fs.mkdtemp(join(tmpdir(), 'nora-chat-simulator-'));
  let runtime, fixture, unregister, unregisterSecrets, unregisterSlashCommands, unregisterHtmlPreviews, unhandle, allowedWindow;
  let closed = false;
  const close = async () => {
    if (closed) return; closed = true;
    unregister?.(); unregisterSecrets?.(); unregisterSlashCommands?.(); unregisterHtmlPreviews?.(); unhandle?.(); ipcMain.removeHandler('simulator:boot');
    await runtime?.host.shutdown(); await fixture?.close();
    await removeDirectory(directory);
  };
  try {
    const common = { bundle: true, platform: 'node', format: 'cjs', external: ['electron'], plugins: [nativeModulesFromRoot(root)],
      tsconfig: join(root, 'tsconfig.json') };
    await build({ ...common, entryPoints: [join(root, 'tests/simulator/main/host.ts')], outfile: join(directory, 'host.cjs') });
    await build({ ...common, entryPoints: [join(root, 'tests/simulator/main/preload.ts')], outfile: join(directory, 'preload.cjs') });
    // The MCP App scenario's widget, read by the simulated provider from the simulator directory.
    await build({ entryPoints: [join(root, 'tests/simulator/widget/buildHealth.ts')], bundle: true, minify: true, platform: 'browser', format: 'iife',
      tsconfig: join(root, 'tsconfig.json'), outfile: join(directory, 'mcp-app-widget.js') });
    const { createSimulatorHost, registerConversationIpc, registerSecretIpc, registerSlashCommandsIpc, registerHtmlPreviewIpc, simulatedSlashCommands, secretPromptsChangedChannel, secretVaultChangedChannel, SIMULATOR_APP_SCHEME } = require(join(directory, 'host.cjs'));
    if (SIMULATOR_APP_SCHEME !== WIDGET_SCHEME) throw new Error(`Widget scheme mismatch: ${SIMULATOR_APP_SCHEME}`);
    const send = (channel, payload) => { if (allowedWindow && !allowedWindow.isDestroyed()) allowedWindow.webContents.send(channel, payload); };
    runtime = createSimulatorHost(directory, options.speed ?? 1, {
      promptsChanged: prompts => send(secretPromptsChangedChannel, prompts), vaultChanged: secrets => send(secretVaultChangedChannel, secrets) });
    await app.whenReady();
    protocol.handle(WIDGET_SCHEME, request => runtime.mcpAppFrames.respond(new URL(request.url)) ?? new Response('Not found', { status: 404 }));
    unhandle = () => protocol.unhandle(WIDGET_SCHEME);
    const allowed = event => !!allowedWindow && !allowedWindow.isDestroyed()
      && event.sender.id === allowedWindow.webContents.id && event.senderFrame?.url === allowedWindow.webContents.getURL()
      && event.senderFrame.url.startsWith('file:');
    unregister = registerConversationIpc({ ipc: ipcMain, resolveHost: id => id === runtime.host.environmentId ? runtime.host : null, isAllowedSender: allowed,
      mcpAppFrames: runtime.mcpAppFrames });
    unregisterSecrets = registerSecretIpc({ ipc: ipcMain, isAllowedSender: allowed, secrets: runtime.secrets });
    unregisterSlashCommands = registerSlashCommandsIpc({ ipc: ipcMain, isAllowedSender: allowed, list: async () => [...simulatedSlashCommands] });
    unregisterHtmlPreviews = registerHtmlPreviewIpc({ ipc: ipcMain, isAllowedSender: allowed, frames: runtime.mcpAppFrames });
    ipcMain.handle('simulator:boot', event => { if (!allowed(event)) throw new Error('Simulator window only'); return runtime.boot; });
    fixture = await createFixtureHost('tests/simulator/renderer/Simulator.tsx', {
      preload: join(directory, 'preload.cjs'), watch: options.watch ?? false, visible: options.visible ?? false, width: 1360, title: 'Nora · Developer chat simulator',
      onWindow(window) {
        allowedWindow = window;
        window.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, done) => done({ cancel: true }));
        window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        window.webContents.on('will-navigate', event => event.preventDefault());
      }
    });
    return { ...fixture, close };
  } catch (error) { await close(); throw error; }
}
module.exports = { createChatSimulator };
