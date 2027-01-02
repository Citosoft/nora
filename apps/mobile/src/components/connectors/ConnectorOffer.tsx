import type { ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";
import { PromptCard } from "@/components/approvals/PromptCard";
import { ConnectorSignIn } from "./ConnectorSignIn";

/** A service a bot offered to set up at the end of its reply. */
export function ConnectorOffer({ service }: { service: ConnectorGalleryEntry }) {
  return (
    <PromptCard icon="link" title={service.name} summary={service.summary} accessibilityLabel={`Connect ${service.name}`}>
      <ConnectorSignIn name={service.name} target={{ kind: "service", galleryId: service.id }} />
    </PromptCard>
  );
}
