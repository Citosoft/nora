import type { LoginAttempts } from "@main/types/execution/signIn.types";

/**
 * Remembers how the latest browser sign-in ended. The account alone cannot say: signing back in to the same one after
 * its login expired changes nothing that a read shows.
 */
export function createLoginAttempts(): LoginAttempts {
  let latest: symbol | null = null;
  let state: ReturnType<LoginAttempts["state"]>;
  return {
    state: () => state,
    begin(finished) {
      const attempt = Symbol("login");
      latest = attempt;
      state = "pending";
      const settle = (next: "completed" | "failed"): void => { if (latest === attempt) state = next; };
      void finished.then((success) => settle(success ? "completed" : "failed"), () => settle("failed"));
    }
  };
}
