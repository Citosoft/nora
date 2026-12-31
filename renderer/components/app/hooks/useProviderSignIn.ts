import { useCallback, useEffect, useRef, useState } from "react";
import { useProviderAccountRequests } from "@/components/app/hooks/useProviderAccountRequests";
import type { ProviderAccountView, SignInProvider, ProviderSignInState } from "@/components/app/types/providerAccount.types";
import type { ProviderLoginMethod } from "@shared/types/provider/account.types";

/** Signs in one provider in place, for as long as its control is shown. */
export function useProviderSignIn({ kind, instanceId }: Pick<SignInProvider, "kind" | "instanceId">) {
  const { readAccount, signInAccount } = useProviderAccountRequests();
  const [state, setState] = useState<ProviderSignInState>({ status: "needed", error: null });
  const [loginMethods, setLoginMethods] = useState<readonly ProviderLoginMethod[]>([]);
  const before = useRef<ProviderAccountView | undefined>(undefined);
  const attempt = useRef(0);

  useEffect(() => {
    const current = ++attempt.current;
    before.current = undefined;
    setState({ status: "needed", error: null });
    void readAccount({ kind, instanceId }).then(({ view, loginMethods: methods }) => {
      if (attempt.current !== current) return;
      before.current = view;
      setLoginMethods(methods ?? []);
    });
    return () => { attempt.current += 1; };
  }, [kind, instanceId, readAccount]);

  const signIn = useCallback(async (methodId?: string): Promise<void> => {
    const current = ++attempt.current;
    const isCurrent = (): boolean => attempt.current === current;
    setState({ status: "signing-in" });
    // Without an account to compare with, a login that has expired would pass for one that just finished.
    before.current ??= (await readAccount({ kind, instanceId })).view;
    if (!isCurrent()) return;
    const { finished, view } = await signInAccount({ kind, instanceId }, { before: before.current, methodId, isCurrent });
    if (!isCurrent()) return;
    setState(finished ? { status: "signed-in" }
      : { status: "needed", error: view.status === "error" ? view.message : "Sign-in wasn’t confirmed. Try again, or retry your message if you finished it." });
  }, [kind, instanceId, readAccount, signInAccount]);

  return { state, loginMethods, signIn };
}
