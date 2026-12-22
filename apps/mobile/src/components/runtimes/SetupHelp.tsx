import { layout } from "@/theme/tokens";
import { connectComputerSteps } from "@/state/helpPages";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { StepNumber } from "@/components/help/StepNumber";

/** How a computer appears here; shown while there are none. */
export function SetupHelp() {
  return (
    <ListSection header="Connect a computer" separatorInset={layout.iconRowInset} footer="Your computer then shows up here automatically.">
      {connectComputerSteps.map((step, index) => <ListRow key={step.title} title={step.title} subtitle={step.text} subtitleLines={0} leading={<StepNumber value={index + 1} />} />)}
    </ListSection>
  );
}
