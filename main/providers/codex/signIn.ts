import { z } from "zod";
import { ProviderSignInError } from "@main/execution/signInError";
import type { ProviderSignInOptions } from "@main/types/execution/signIn.types";
import type { CodexSignInCompletion, CodexSignIns } from "@main/types/execution/codexSignIn.types";
import type { StdioRpc } from "./stdioRpc";

export const CODEX_LOGIN_COMPLETED = "account/login/completed";
/** How long a sign-in nobody finishes may keep the app-server open. */
const BROWSER_SIGN_IN_MS = 20 * 60_000;
const startSchema = z.object({ loginId: z.string().min(1), verificationUrl: z.string(), userCode: z.string() });
const completedSchema = z.object({ loginId: z.string().nullish(), success: z.boolean() });

/**
 * ChatGPT sign-in with a code typed into a page on any device. It must run in the app-server Nora goes on using, because
 * another one would keep its old credentials.
 */
export function createCodexSignIns(): CodexSignIns {
  const listeners = new Set<(completion: CodexSignInCompletion) => void>();
  return {
    active: () => listeners.size > 0,
    completed(params) {
      const parsed = completedSchema.safeParse(params);
      if (parsed.success) for (const listener of [...listeners]) listener({ loginId: parsed.data.loginId ?? null, success: parsed.data.success });
    },
    disconnected() { for (const listener of [...listeners]) listener({ loginId: null, success: false }); },
    watch() {
      const early: CodexSignInCompletion[] = [];
      let settle: (completion: CodexSignInCompletion) => void = (completion) => { early.push(completion); };
      const listener = (completion: CodexSignInCompletion): void => settle(completion);
      const stop = (): void => { listeners.delete(listener); };
      listeners.add(listener);
      return {
        stop,
        async finished(loginId) {
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            return await new Promise<boolean>((resolve) => {
              timer = setTimeout(() => resolve(false), BROWSER_SIGN_IN_MS);
              timer.unref?.();
              settle = (completion) => { if (completion.loginId === null || loginId === null || completion.loginId === loginId) resolve(completion.success); };
              early.forEach(settle);
            });
          } finally { clearTimeout(timer); stop(); }
        }
      };
    },
    async run(rpc: StdioRpc, { signal, onPrompt }: ProviderSignInOptions) {
      let loginId: string | null = null;
      const watch = this.watch();
      try {
        const started = await rpc.request("account/login/start", { type: "chatgptDeviceCode" }, startSchema).catch(() => {
          throw new ProviderSignInError("Codex could not start sign-in. Check that device code sign-in is turned on in your ChatGPT security settings, and that Codex is up to date on that computer.");
        });
        loginId = started.loginId;
        onPrompt({ url: started.verificationUrl, userCode: started.userCode, acceptsCode: false });
        const aborted = new Promise<boolean>((resolve) => {
          if (signal.aborted) resolve(false);
          signal.addEventListener("abort", () => resolve(false), { once: true });
        });
        const success = await Promise.race([watch.finished(loginId), aborted]);
        if (!success) throw new ProviderSignInError("Codex sign-in was refused or ran out of time. Try again.");
      } finally {
        watch.stop();
        if (signal.aborted && loginId) void rpc.request("account/login/cancel", { loginId }, z.looseObject({})).catch(() => {});
      }
    }
  };
}
