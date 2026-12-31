import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { commandLaunch } from "@main/helpers/commandLaunch";
import { ProviderSignInError } from "@main/execution/signInError";
import type { ClaudeRuntimeOptions } from "@main/types/execution/claude.types";
import type { ProviderSignIn } from "@main/types/execution/signIn.types";
import { claudeLoginFlag } from "./account";

/** The link stands alone on its line, which must have ended for the link to be whole. */
const LINK_PATTERN = /(https:\/\/\S+)\s/;
const MAX_OUTPUT = 64 * 1024;

/** `claude auth login` also prints its sign-in page and reads back the code that page shows, so any device can finish it. */
export function createClaudeSignIn(runtime: ClaudeRuntimeOptions): ProviderSignIn {
  return async ({ methodId, signal, onPrompt, code }) => {
    const flag = claudeLoginFlag(methodId);
    if (!flag) throw new ProviderSignInError("This Claude sign-in option isn't supported. Refresh and pick another.");
    const launch = commandLaunch(runtime.executablePath, ["auth", "login", flag]);
    const child = spawn(launch.command, launch.args, { cwd: homedir(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
      windowsVerbatimArguments: launch.windowsVerbatimArguments, signal,
      // The page belongs on the device signing in, not on this computer's screen.
      env: { ...process.env, ...runtime.environment, BROWSER: "true" } });
    let output = "";
    let prompted = false;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (prompted) return;
      output = (output + chunk).slice(-MAX_OUTPUT);
      const url = LINK_PATTERN.exec(output)?.[1];
      if (!url) return;
      prompted = true;
      onPrompt({ url, userCode: null, acceptsCode: true });
    });
    child.stderr.resume();
    child.stdin.on("error", () => { /* It may exit before the code arrives; how it exits says what happened. */ });
    void code.then((value) => { child.stdin.write(`${value}\n`); }, () => {});
    const exitCode = await new Promise<number | null>((resolve, reject) => {
      child.once("error", () => reject(new ProviderSignInError(signal.aborted ? "The sign-in was cancelled." : "Claude Code could not start sign-in on that computer.")));
      child.once("close", resolve);
    });
    if (exitCode !== 0) throw new ProviderSignInError(prompted
      ? "Claude did not accept the sign-in. The code may be incomplete or out of date. Try again to get a new one."
      : "Claude Code could not start sign-in. Update Claude Code on that computer, then try again.");
  };
}
