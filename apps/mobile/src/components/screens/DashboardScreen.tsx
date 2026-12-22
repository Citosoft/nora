import { useCallback, useState } from "react";
import { RefreshControl } from "react-native";
import { router } from "expo-router";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import type { ComputerReport, ComputerReports } from "@/types/dashboard.types";
import { routes } from "@/navigation/routes";
import { dashboardHeadline, sameReport } from "@/state/dashboard";
import { useNow } from "@/hooks/useNow";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { NavButton } from "@/components/common/NavButton";
import { Screen } from "@/components/common/Screen";
import { StateView } from "@/components/common/StateView";
import { ComputerCard } from "@/components/dashboard/ComputerCard";
import { DirectoryNotices } from "@/components/runtimes/DirectoryNotices";
import { SetupHelp } from "@/components/runtimes/SetupHelp";

/** Every linked computer at once: what needs you, its bots and the latest chats on each. */
export function DashboardScreen() {
  const directory = useRuntimeDirectory();
  const now = useNow();
  const [reports, setReports] = useState<ComputerReports>({});
  const runtimes = directory.state.status === "ready" ? directory.state.value.runtimes : null;
  const refreshing = directory.state.status === "ready" && directory.state.refreshing;
  const onReport = useCallback((runtimeId: string, report: ComputerReport) => {
    setReports((current) => sameReport(current[runtimeId], report) ? current : { ...current, [runtimeId]: report });
  }, []);
  return (
    <Screen title="Dashboard" largeTitle subtitle={dashboardHeadline(reports, runtimes?.map(({ installationId }) => installationId) ?? null)}
      back={{ label: "Chat", fallbackHref: routes.home }}
      trailing={<NavButton icon="desktop-outline" label="Manage computers" onPress={() => router.push(routes.computers)} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void directory.refresh()} />}>
      <DirectoryNotices directory={directory} now={now} />
      {runtimes?.map((runtime) => <ComputerCard key={runtime.installationId} runtime={runtime} now={now} onReport={onReport} />)}
      {runtimes?.length === 0 ? (
        <>
          <StateView kind="empty" icon="desktop-outline" title="No computers yet" message={`Turn on ${NORA_RELAY_NAME} in Nora Desktop and your computer appears here.`} />
          <SetupHelp />
        </>
      ) : null}
    </Screen>
  );
}
