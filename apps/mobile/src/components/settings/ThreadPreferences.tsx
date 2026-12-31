import type { RemoteSettings } from "@shared/types/remote-access/management.types";
import type { SegmentOption } from "@/types/listUi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useThreadPreferences } from "@/hooks/useThreadPreferences";
import { Banner } from "@/components/common/Banner";
import { ControlRow } from "@/components/common/ControlRow";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { StateView } from "@/components/common/StateView";

const followUps: readonly SegmentOption<RemoteSettings["followUp"]>[] = [{ id: "queue", text: "Queue" }, { id: "steer", text: "Steer" }];
const toolOutputs: readonly SegmentOption<RemoteSettings["toolOutputBudget"]>[] = [{ id: "compact", text: "Compact" }, { id: "provider-default", text: "Default" }];
const followUpDetail: Record<RemoteSettings["followUp"], string> = { queue: "Sent when the current turn ends", steer: "Sent straight to the running turn" };

export function ThreadPreferences({ session }: { session: RuntimeSession }) {
  const { settings, loading, loadError, saveError, change, reload } = useThreadPreferences(session);
  return <>
    {loading ? <StateView kind="loading" message="Loading preferences…" /> : null}
    {loadError ? <StateView kind="error" title="Couldn’t load preferences" message={loadError} onRetry={reload} /> : null}
    {saveError ? <Inset><Banner tone="danger" title="Couldn’t save" message={saveError} /></Inset> : null}
    {settings ? <ListSection header="Chats">
      <ListRow title="Automatic titles" subtitle="Name chats from the first message" switchedOn={settings.automaticTitles}
        onPress={() => change({ automaticTitles: !settings.automaticTitles })} />
      <ListRow title="Automatic memory" subtitle="Remember useful things from finished chats" switchedOn={settings.automaticMemory}
        onPress={() => change({ automaticMemory: !settings.automaticMemory })} />
      <ControlRow title="Follow-ups" subtitle={followUpDetail[settings.followUp]}>
        <SegmentedControl label="Follow-up messages" options={followUps} selectedId={settings.followUp} onSelect={(followUp) => change({ followUp })} />
      </ControlRow>
      <ControlRow title="Tool output">
        <SegmentedControl label="Tool output" options={toolOutputs} selectedId={settings.toolOutputBudget} onSelect={(toolOutputBudget) => change({ toolOutputBudget })} />
      </ControlRow>
    </ListSection> : null}
  </>;
}
