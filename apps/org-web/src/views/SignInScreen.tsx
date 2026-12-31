import { SignIn } from "@clerk/react";
import noraMark from "@/assets/noraMark.svg";
import type { ConsoleSignInPurpose } from "@/types/route.types";

const HEADINGS: Readonly<Record<ConsoleSignInPurpose, string>> = { admin: "Sign in to Nora admin", join: "Sign in to accept your invite" };
const explain = (purpose: ConsoleSignInPurpose, serverName: string): string => {
  switch (purpose) {
    case "admin": return `Manage your organisation on ${serverName}.`;
    case "join": return "Use the email address the invite was sent to. You can create an account here if you need one.";
  }
};

/** Hash routing keeps every sign-in step on the one page the server serves. */
export function SignInScreen({ serverName, purpose }: { readonly serverName: string; readonly purpose: ConsoleSignInPurpose }) {
  return (
    <div className="gate"><main className="gate-panel sign-in">
      <img src={noraMark} alt="Nora" width={40} height={40} />
      <h1>{HEADINGS[purpose]}</h1>
      <p>{explain(purpose, serverName)}</p>
      <SignIn routing="hash" withSignUp appearance={{ elements: { header: { display: "none" } } }} />
    </main></div>
  );
}
