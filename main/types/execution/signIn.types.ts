import type { SignInPrompt } from "@shared/types/remote-access/agentAccounts.types";
import type { ProviderLoginState } from "@shared/types/provider/account.types";

/** A sign-in finished in a browser on any device. */
export interface ProviderSignInOptions {
  methodId?: string;
  signal: AbortSignal;
  onPrompt(prompt: SignInPrompt): void;
  /** Resolves with the code the page showed, for a prompt that accepts one. */
  code: Promise<string>;
}
/** The latest sign-in started from an account request; `finished` resolves to whether it succeeded. */
export interface LoginAttempts {
  begin(finished: Promise<boolean>): void;
  state(): ProviderLoginState | undefined;
}
/** Resolves once signed in; rejects with a `ProviderSignInError` when that failed. */
export type ProviderSignIn = (options: ProviderSignInOptions) => Promise<void>;
