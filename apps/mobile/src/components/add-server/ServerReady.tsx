import { router } from "expo-router";
import { layout } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";

/** The server is on the account; what it still needs before an agent can work there. */
export function ServerReady({ installationId, name, already }: { installationId: string; name: string; already: boolean }) {
  return <>
    <Inset><Banner tone="success" title={already ? `${name} is already on your account` : `${name} is on your account`}
      message={already ? "There was nothing to install." : "A new server can take a minute or two to answer."} /></Inset>
    <ListSection header="Next" separatorInset={layout.rowIconInset}>
      <ListRow title="Sign in an agent" subtitle="Claude, Codex and others, with your own account" icon="sparkles-outline" accessory="chevron" onPress={() => router.push(routes.agents(installationId))} />
      <ListRow title="Add a project" subtitle="A Git repository or a folder on the server" icon="folder-outline" accessory="chevron" onPress={() => router.push(routes.projects(installationId))} />
    </ListSection>
  </>;
}
