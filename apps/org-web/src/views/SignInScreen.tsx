import { SignIn } from "@clerk/react";
import noraMark from "@/assets/noraMark.svg";

/** Hash routing keeps every sign-in step on the one page the server serves. */
export function SignInScreen({ serverName, joining }: { readonly serverName: string; readonly joining: boolean }) {
  return (
    <div className="gate"><main className="gate-panel sign-in">
      <img src={noraMark} alt="Nora" width={40} height={40} />
      <h1>{joining ? "Sign in to accept your invite" : "Sign in to Nora admin"}</h1>
      <p>{joining ? "Use the email address the invite was sent to. You can create an account here if you need one." : `Manage your organisation on ${serverName}.`}</p>
      <SignIn routing="hash" withSignUp appearance={{ elements: { header: { display: "none" } } }} />
    </main></div>
  );
}
