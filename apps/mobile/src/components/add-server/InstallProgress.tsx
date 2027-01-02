import { useState } from "react";
import { ActivityIndicator } from "react-native";
import type { AddServerState } from "@/types/addServer.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { installSteps } from "@/server-setup/installSteps";
import { useTheme } from "@/hooks/useTheme";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Icon } from "@/components/common/Icon";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { ManualInstallSteps } from "./ManualInstallSteps";

interface InstallProgressProps { state: Extract<AddServerState, { status: "installing" }>; onCancel: () => Promise<void> }

/** The server works by itself from here; this only watches. */
export function InstallProgress({ state, onCancel }: InstallProgressProps) {
  const { colors } = useTheme();
  const [cancelling, setCancelling] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const cancel = async (): Promise<void> => {
    setCancelling(true);
    setProblem(null);
    try { await onCancel(); } catch (error) { setProblem(`The setup could not be cancelled. ${errorMessage(error)}`); } finally { setCancelling(false); }
  };
  return <>
    {state.offline ? <Inset><Banner tone="attention" title="Waiting for a connection" message="The server carries on by itself meanwhile." /></Inset> : null}
    {state.manual ? <ManualInstallSteps manual={state.manual} /> : (
      <ListSection footer="The server carries on by itself, so you can lock your phone or leave this page. It usually takes a minute or two.">
        {installSteps(state).map(({ title, progress }) => <ListRow key={title} title={title} disabled={progress === "later"}
          accessibilityLabel={`${title}, ${{ done: "done", now: "in progress", later: "waiting" }[progress]}`}
          trailing={progress === "now" ? <ActivityIndicator color={colors.textMuted} /> : progress === "done" ? <Icon name="checkmark" size={22} color={colors.accent} /> : null} />)}
      </ListSection>
    )}
    <Inset>
      {problem ? <Banner tone="danger" title="Not cancelled" message={problem} /> : null}
      <Button label="Cancel" variant="ghost" busy={cancelling} onPress={() => void cancel()} />
    </Inset>
  </>;
}
