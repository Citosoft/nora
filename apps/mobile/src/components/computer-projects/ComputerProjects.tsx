import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { IconName } from "@/types/icon.types";
import type { RemoteProject } from "@shared/types/remote-access/runtimeApi.types";
import { router } from "expo-router";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { layout } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { useProjects } from "@/hooks/useProjects";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { StateView } from "@/components/common/StateView";
import { AddProject } from "./AddProject";

const projectIcons: Record<RemoteProject["kind"], IconName> = { personal: "person-outline", folder: "folder-outline", repository: "git-branch-outline" };

/** The projects on a computer, each a tap from a new thread, and adding more. */
export function ComputerProjects({ runtime: { session, snapshot: { info } } }: { runtime: ConnectedRuntime }) {
  const { state, refresh } = useProjects(session);
  const known = info.status === "ready" ? info.value : null;
  const adding = capabilityGate(known, "workspaces.add");
  const projects = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  return <>
    {!projects && state.status === "loading" ? <StateView kind="loading" message="Loading projects…" /> : null}
    {!projects && state.status === "error" ? <StateView kind="error" title="Couldn’t load projects" message={state.message} onRetry={refresh} /> : null}
    {projects?.length ? <ListSection header="On this computer" separatorInset={layout.rowIconInset}>
      {projects.map(({ id, name, kind }) => <ListRow key={id} title={name} titleLines={1} icon={projectIcons[kind]} accessory="chevron" accessibilityHint="Starts a thread here"
        onPress={() => router.push(routes.newConversation(session.runtimeId, id))} />)}
    </ListSection> : null}
    {adding.enabled ? <AddProject session={session} onAdded={refresh} /> : known ? <Inset><Banner tone="neutral" title="Adding projects" message={adding.reason} /></Inset> : null}
  </>;
}
