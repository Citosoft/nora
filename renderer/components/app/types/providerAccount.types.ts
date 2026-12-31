import type { ReactNode } from "react";
import type { ProviderAccount, ProviderAccountAction, ProviderAccountResult, ProviderConnectionKind, ProviderLoginMethod, ProviderLoginState } from "@shared/types/provider/account.types";
import type { ExecutionFailure, ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ChatWorkThread } from "./chatPanels.types";
import type { RemoteHostIdentity } from "./remoteRuntimes.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

/** Settings view of one provider runtime's account, keyed by native provider kind. */
export type ProviderAccountView =
  | { status: "loading" }
  | { status: "ready"; account: ProviderAccount; connection?: ProviderConnectionKind; login?: ProviderLoginState }
  | { status: "signing-in" }
  | { status: "error"; message: string };

/** `loginMethods` empty means the runtime has one default sign-in; `onSignIn` receives the picked method's id, if any. */
export interface ProviderAccountStatusProps {
  providerLabel: string;
  view: ProviderAccountView;
  loginMethods: readonly ProviderLoginMethod[];
  onSignIn(methodId?: string): void;
  /** When true, omits the inline sign-in button so the parent row can align it alongside other row actions. */
  hideAction?: boolean;
  actionClassName?: string;
}
/** `label` names the action ("Sign in", "Sign in again"); with several methods it opens a menu of them. */
export interface ProviderSignInButtonProps {
  providerLabel: string;
  label: string;
  loginMethods: readonly ProviderLoginMethod[];
  onSignIn(methodId?: string): void;
  className?: string;
}
export interface ProviderAccountRowProps { children: ReactNode; action?: ReactNode; }

/** `finished` is false when the sign-in failed, ran out of time or was abandoned; `view` is what to show either way. */
export interface ProviderSignInResult { finished: boolean; view: ProviderAccountView; }
export interface ProviderSignInDependencies {
  call(action: ProviderAccountAction): Promise<ProviderAccountResult>;
  openUrl(url: string): Promise<void>;
  wait(delayMs: number): Promise<void>;
  now(): number;
}
export interface ProviderSignInAttempt {
  /** The account shown when the sign-in started. */
  before: ProviderAccountView | undefined;
  methodId?: string;
  isCurrent(): boolean;
}
export type SignInProvider = Pick<NativeProvider, "kind" | "instanceId" | "label">;
export type ProviderSignInState = { status: "needed"; error: string | null } | { status: "signing-in" } | { status: "signed-in" };
export interface ProviderSignInRowProps { provider: SignInProvider; }
export interface ProviderSignInControlProps extends ProviderSignInRowProps { className?: string; buttonClassName?: string; }
export interface ThreadSignInCardProps {
  provider: SignInProvider;
  /** The failed message can be sent again; null when there is nothing to resend. */
  onRetry: (() => void) | null;
  retryDisabled: boolean;
  onOpenSettings?: () => void;
}
export interface RemoteSignInCardProps extends ThreadSignInCardProps { computer: RemoteHostIdentity; }
export interface SignInNeedInput {
  failure: ExecutionFailure | null;
  /** Null for a chat, which has no provider of its own. */
  binding: Pick<ProviderBinding, "kind" | "instanceId"> | null;
  /** Newest first. */
  workThreads: readonly Pick<ChatWorkThread, "providerKind" | "instanceId" | "latestRun">[];
  providers: readonly NativeProvider[];
}
export interface ThreadSignInCardFrameProps extends ThreadSignInCardProps {
  title: string;
  detail: string;
  error?: string | null;
  signedIn: boolean;
  /** The sign-in control; absent while signing in and once signed in. */
  action?: ReactNode;
}
