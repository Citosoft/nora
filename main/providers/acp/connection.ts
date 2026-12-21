import { spawn } from "node:child_process";
import { commandLaunch } from "@main/helpers/commandLaunch";
import { Readable, Writable } from "node:stream";
import { client, methods, ndJsonStream, PROTOCOL_VERSION, RequestError } from "@agentclientprotocol/sdk";
import type { SendRequestOptions } from "@agentclientprotocol/sdk";
import type { AcpConnectionHandlers, AcpLiveConnection, AcpOptions } from "@main/types/execution/acp.types";
import { APP_VERSION } from "@shared/appMeta";
import { CURSOR_ASK_QUESTION, cursorQuestionSchema } from "./cursorQuestions";

const DEFAULT_SETUP_TIMEOUT_MS = 30_000;
const STDERR_TAIL_MAX_CHARS = 4_000;
const JSONRPC_REQUEST_CANCELLED = -32800;

export function withAcpTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); timer.unref(); })])
    .finally(() => clearTimeout(timer));
}

/**
 * Runs an ACP request with a deadline and optional external abort signal, sending `$/cancel_request`
 * via the SDK's `cancellationSignal` whenever the deadline expires or the external signal aborts.
 */
export async function withAcpCancellableTimeout<T>(
  start: (options: SendRequestOptions) => Promise<T>,
  ms: number,
  message: string,
  externalSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = (): void => { controller.abort(externalSignal?.reason); };
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(message));
  }, ms);
  timer.unref();
  try {
    return await start({ cancellationSignal: controller.signal, stopWaitingOnCancel: true });
  } catch (error) {
    if (timedOut && error instanceof RequestError && error.code === JSONRPC_REQUEST_CANCELLED) {
      throw new Error(message);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Starts the agent's ACP server over stdio and completes `initialize`. Nora advertises workspace-contained
 * filesystem, client terminal, compaction, and form elicitation capabilities.
 */
export async function openAcpConnection(
  options: Pick<AcpOptions, "kind" | "label" | "executable" | "args" | "environment" | "setupTimeoutMs">,
  handlers: AcpConnectionHandlers
): Promise<AcpLiveConnection> {
  const launch = commandLaunch(options.executable, options.args);
  const child = spawn(launch.command, launch.args, { env: { ...process.env, ...options.environment }, stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true, windowsVerbatimArguments: launch.windowsVerbatimArguments });
  // Agents log diagnostics to stderr; drain continuously into a bounded tail so the pipe never blocks.
  let stderrTail = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    stderrTail = (stderrTail + chunk).slice(-STDERR_TAIL_MAX_CHARS);
  });
  const recentStderr = (): string => stderrTail.trim();
  const spawned = new Promise<void>((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
  // Node types web streams with an untyped chunk; the ACP transport reads and writes bytes.
  const stream = ndJsonStream(Writable.toWeb(child.stdin) as WritableStream<Uint8Array>, Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>);
  const app = client({ name: "nora" })
    .onNotification(methods.client.session.update, ({ params }) => handlers.onUpdate(params))
    .onRequest(methods.client.session.requestPermission, ({ params, signal }) => handlers.onPermission(params, signal))
    .onRequest(methods.client.elicitation.create, ({ params, signal }) => handlers.onElicitation(params, signal))
    .onNotification(methods.client.elicitation.complete, ({ params }) => handlers.onElicitationComplete(params))
    .onRequest(methods.client.fs.readTextFile, ({ params, signal }) => handlers.onReadTextFile(params, signal))
    .onRequest(methods.client.fs.writeTextFile, ({ params, signal }) => handlers.onWriteTextFile(params, signal))
    .onRequest(methods.client.terminal.create, ({ params, signal }) => handlers.onTerminalCreate(params, signal))
    .onRequest(methods.client.terminal.output, ({ params, signal }) => handlers.onTerminalOutput(params, signal))
    .onRequest(methods.client.terminal.waitForExit, ({ params, signal }) => handlers.onTerminalWaitForExit(params, signal))
    .onRequest(methods.client.terminal.kill, ({ params, signal }) => handlers.onTerminalKill(params, signal))
    .onRequest(methods.client.terminal.release, ({ params, signal }) => handlers.onTerminalRelease(params, signal));
  if (options.kind === "cursor") {
    app.onRequest(CURSOR_ASK_QUESTION, cursorQuestionSchema, ({ params, signal }) => handlers.onCursorQuestion(params, signal));
  }
  const connection = app.connect(stream);
  let exited = false;
  const close = (): void => {
    if (exited) return;
    exited = true;
    connection.close();
    if (child.exitCode === null && child.signalCode === null) child.kill();
    handlers.onExit();
  };
  child.once("exit", close);
  child.once("error", close);
  void connection.closed.then(close, close);
  try {
    await spawned;
    const init = await withAcpCancellableTimeout(
      (requestOptions) => connection.agent.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {
          fs: { readTextFile: true, writeTextFile: true },
          terminal: true,
          session: { compaction: {} },
          elicitation: { form: {}, url: {} }
        },
        clientInfo: { name: "nora", title: "Nora", version: APP_VERSION }
      }, requestOptions),
      options.setupTimeoutMs ?? DEFAULT_SETUP_TIMEOUT_MS,
      `${options.label} did not finish starting its ACP server`
    );
    if (init.protocolVersion !== PROTOCOL_VERSION) throw new Error(`${options.label} speaks an unsupported ACP version`);
    return { agent: connection.agent, init, closed: connection.closed.catch(() => {}), recentStderr, close };
  } catch (error) {
    close();
    throw error;
  }
}
