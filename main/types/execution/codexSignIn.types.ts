import type { JsonValue } from "./rpc.types";
import type { StdioRpc } from "@main/providers/codex/stdioRpc";
import type { ProviderSignInOptions } from "./signIn.types";

/** `loginId` is null when the app-server did not say which sign-in ended, or went away. */
export interface CodexSignInCompletion { loginId: string | null; success: boolean }
export interface CodexSignInWatch {
  /** Resolves with how that sign-in ended; one nobody finishes counts as failed after a while. */
  finished(loginId: string | null): Promise<boolean>;
  /** Stops listening when the sign-in never started. */
  stop(): void;
}
export interface CodexSignIns {
  /** The app-server must stay open while a sign-in is under way. */
  active(): boolean;
  completed(params: JsonValue): void;
  disconnected(): void;
  /** Starts listening for a sign-in about to be requested, whose answer and completion can arrive together. */
  watch(): CodexSignInWatch;
  run(rpc: StdioRpc, options: ProviderSignInOptions): Promise<void>;
}
