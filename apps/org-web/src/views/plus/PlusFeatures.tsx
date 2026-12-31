import { Check, Clock } from "lucide-react";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { PLUS_COMING, PLUS_INCLUDES } from "@/logic/plusPage";

/** What Nora Plus gives today, kept apart from what is still being built. */
export function PlusFeatures() {
  return <>
    <ul className="plus-includes">{PLUS_INCLUDES.map((item) => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}</ul>
    <div className="plus-coming">
      <h3>Coming to {NORA_PLUS_NAME}</h3>
      <ul className="plus-includes">{PLUS_COMING.map((item) => <li key={item}><Clock size={16} aria-hidden="true" />{item}</li>)}</ul>
    </div>
  </>;
}
