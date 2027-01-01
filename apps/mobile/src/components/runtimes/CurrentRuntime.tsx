import type { ReactNode } from "react";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import { useCurrentRuntime } from "@/hooks/useCurrentRuntime";
import { useNow } from "@/hooks/useNow";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { Screen } from "@/components/common/Screen";
import { StateView } from "@/components/common/StateView";
import { DirectoryNotices } from "./DirectoryNotices";
import { SetupHelp } from "./SetupHelp";

/** A tab about the computer in use. Stands in for it while computers load, and explains how to link one when there are none. */
export function CurrentRuntime({ title, children }: { title: string; children: (runtimeId: string) => ReactNode }) {
  const { runtimeId } = useCurrentRuntime();
  const directory = useRuntimeDirectory();
  const now = useNow();
  if (runtimeId) return <>{children(runtimeId)}</>;
  return (
    <Screen title={title} largeTitle>
      <DirectoryNotices directory={directory} now={now} />
      {directory.state.status === "ready" && directory.state.value.runtimes.length === 0 ? (
        <>
          <StateView kind="empty" icon="desktop-outline" title="No computers yet" message={`Turn on ${NORA_RELAY_NAME} in Nora Desktop and your computer appears here.`} />
          <SetupHelp />
        </>
      ) : null}
    </Screen>
  );
}
