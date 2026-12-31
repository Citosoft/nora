import { Laptop, Server } from "lucide-react";
import { BotAvatar } from "@/components/BotAvatar";
import { EXAMPLE_BOTS } from "@/logic/plusPage";

/** What Nora Plus is for, at a glance: the laptop is off and the server's bots are still at work. */
export function PlusScene() {
  return (
    <div className="plus-scene" role="img" aria-label="An example: your laptop is off while three bots keep working on your server.">
      <div className="plus-machine off">
        <p><Laptop size={16} aria-hidden="true" />Your laptop<span>Off</span></p>
      </div>
      <div className="plus-machine">
        <p><Server size={16} aria-hidden="true" />Your server<span className="on">Working</span></p>
        <ul>{EXAMPLE_BOTS.map((bot) => <li key={bot.name}><BotAvatar avatar={bot.avatar} /><strong>{bot.name}</strong><span>{bot.work}</span></li>)}</ul>
      </div>
    </div>
  );
}
