import { useEffect } from "react";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import noraMark from "@/assets/noraMark.svg";
import { PLUS_QUESTIONS } from "@/logic/plusPage";
import type { PlusPageProps } from "@/types/plus.types";
import { PlusScene } from "./PlusScene";

const WEBSITE = "https://www.withnora.run";

/** Nora Plus in the website's style rather than the console's, because people arrive from the app or the pricing page. */
export function PlusPage({ accountMenu, children }: PlusPageProps) {
  useEffect(() => { document.title = NORA_PLUS_NAME; }, []);
  return (
    <div className="plus">
      <header className="plus-bar">
        <a href={WEBSITE}><img src={noraMark} alt="" width={28} height={28} />Nora</a>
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
          <section className="plus-card" aria-label="Your plan">{children}</section>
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
