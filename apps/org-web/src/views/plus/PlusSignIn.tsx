import { SignIn } from "@clerk/react";
import { PlusFeatures } from "./PlusFeatures";
import { PlusPage } from "./PlusPage";

/** Clerk's form without its own card, because it already sits in the page's. */
const BARE = {
  elements: {
    header: { display: "none" }, rootBox: { width: "100%" }, cardBox: { width: "100%", border: 0, boxShadow: "none" },
    card: { padding: "0.25rem", background: "transparent", boxShadow: "none" }, footer: { background: "transparent" }
  }
} as const;

export function PlusSignIn() {
  return <PlusPage>
    <div className="plus-card-head"><h2>Sign in to get Nora Plus</h2></div>
    <p className="plus-note">Use the same account as in the Nora app.</p>
    <SignIn routing="hash" withSignUp appearance={BARE} />
    <PlusFeatures />
  </PlusPage>;
}
