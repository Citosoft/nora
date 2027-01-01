import { useEffect } from "react";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { Grain } from "@/components/Grain";
import { NoraMark } from "@/components/NoraMark";
import { PLUS_QUESTIONS } from "@/logic/plusPage";
import type { PlusPageProps } from "@/types/plus.types";
import { PlusScene } from "./PlusScene";

const WEBSITE = "https://www.withnora.run";

/** Nora Plus in the website's style rather than the console's, because people arrive from the app or the pricing page. */
export function PlusPage({ accountMenu, children }: PlusPageProps) {
  useEffect(() => { document.title = NORA_PLUS_NAME; }, []);
  return (
    <div className="plus">
      <Grain className="plus-wash" grain={0.17} seed={7.4} />
      <header className="plus-bar">
        <a href={WEBSITE}><NoraMark size={28} alt="" />Nora</a>
        <a className="plus-bar-link" href={`${WEBSITE}/pricing`}>Compare plans</a>
        {accountMenu}
      </header>
      <main>
        <div className="plus-top">
          <div className="plus-hero">
            <p className="plus-eyebrow">{NORA_PLUS_NAME}</p>
            <h1>Keep your bots working. <span>Even when your computer is off.</span></h1>
            <p className="plus-lede">Put bots on a server and they carry on overnight, at weekends and while you travel. Check in from any of your computers, or your phone.</p>
          </div>
          <section className="plus-card" aria-label="Your plan"><Grain className="plus-card-wash" grain={0.2} seed={6.2} />{children}</section>
          <PlusScene />
        </div>
        <section className="plus-questions" aria-labelledby="plus-questions">
          <h2 id="plus-questions">Questions</h2>
          <dl>{PLUS_QUESTIONS.map(({ question, answer }) => <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>)}</dl>
        </section>
      </main>
    </div>
  );
}
