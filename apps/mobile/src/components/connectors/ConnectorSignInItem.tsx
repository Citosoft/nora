import type { TimelineItemOf } from "@/types/conversationState.types";
import { useConnectors } from "@/hooks/useConnectors";
import { PromptCard } from "@/components/approvals/PromptCard";
import { Banner } from "@/components/common/Banner";
import { ConnectorSignIn } from "./ConnectorSignIn";

/** A server that refused an agent until the user signs in. Only Nora's own connectors can be signed in to from here. */
export function ConnectorSignInItem({ item }: { item: TimelineItemOf<"connector-sign-in"> }) {
  const connector = useConnectors().state?.connectors.find(({ serverName }) => serverName === item.server);
  if (!connector) return <Banner tone="attention" title={`${item.server} needs you to sign in`} message={item.reason ?? "Finish signing in to this connector in Nora Desktop on your computer."} />;
  return (
    <PromptCard icon="link" title={connector.name} summary={item.reason ?? "Needs you to sign in"} accessibilityLabel={`Connect ${connector.name}`}>
      <ConnectorSignIn name={connector.name} target={{ kind: "connector", connectorId: connector.id }} />
    </PromptCard>
  );
}
