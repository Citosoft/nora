import { layout } from "@/theme/tokens";
import { connectComputerSteps } from "@/state/helpPages";
import { AddServerRow } from "@/components/add-server/AddServerRow";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { StepNumber } from "@/components/help/StepNumber";

/** The ways to get a computer here; shown while there are none. */
export function SetupHelp() {
  return <>
    <ListSection header="Connect a computer" separatorInset={layout.iconRowInset} footer="Your computer then shows up here automatically.">
      {connectComputerSteps.map((step, index) => <ListRow key={step.title} title={step.title} subtitle={step.text} subtitleLines={0} leading={<StepNumber value={index + 1} />} />)}
    </ListSection>
    <ListSection header="Or use a server" footer="Nora can install itself on a Linux server you have, so your agents work without a computer of yours being on."><AddServerRow /></ListSection>
  </>;
}
