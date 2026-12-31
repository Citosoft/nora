import { ExternalLink } from "lucide-react";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { FactList } from "@/components/FactList";
import { formatMoney } from "@/logic/billing";
import { trialNote } from "@/logic/plusPage";
import type { PlusPlanProps } from "@/types/plus.types";
import { PlusFeatures } from "./PlusFeatures";

/** The plan as this person has it: what it costs, what it includes and the one thing to do next. */
export function PlusPlan({ plan, summary, confirming, busy, error, onOpen, onCheck }: PlusPlanProps) {
  const { action, urgent, facts, hasHistory } = summary;
  const trial = confirming ? null : trialNote(plan, Date.now());
  const status = confirming ? "Confirming payment" : summary.status;
  return <>
    <div className="plus-card-head">
      <h2>{NORA_PLUS_NAME}</h2>
      {status !== null && <span className={urgent ? "plus-status urgent" : "plus-status"}>{status}</span>}
    </div>
    <p className="plus-price"><strong>{formatMoney(plan.unitAmount, plan.currency)}</strong> per month</p>
    <p className={urgent ? "error" : "plus-note"} role={urgent ? "alert" : confirming ? "status" : undefined}>
      {confirming ? "Stripe is confirming your payment. This usually takes a few seconds." : summary.detail}
    </p>
    {facts.length > 0 && <FactList facts={facts} />}
    {plan.state === "active" && !confirming && <p className="plus-note">You can close this page. In the Nora app, choose “I’ve subscribed” to use it straight away.</p>}
    {error !== null && <p className="error" role="alert">{error}</p>}
    {trial !== null && <p className="plus-trial">{trial}</p>}
    <div className="plus-actions">
      {confirming ? <button type="button" className="button" onClick={onCheck}>Check again</button> : <>
        {action && <button type="button" className="button primary" disabled={busy} onClick={() => onOpen(action.id)}>{action.label}<ExternalLink size={14} aria-hidden="true" /></button>}
        {hasHistory && action?.id !== "manage" && <button type="button" className="button" disabled={busy} onClick={() => onOpen("manage")}>Manage billing<ExternalLink size={14} aria-hidden="true" /></button>}
      </>}
    </div>
    <PlusFeatures />
  </>;
}
