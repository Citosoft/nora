import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { BotAvatar } from "@shared/types/bots/bots.types";
import type { LibraryItem, LibraryKind, LibraryVersion } from "@shared/types/org-server/library.types";
import type { OrgDetail } from "@shared/types/org-server/organizations.types";
import type { Navigate } from "./route.types";

export interface LibraryPageProps {
  readonly client: OrgServerClient;
  readonly detail: OrgDetail;
  readonly navigate: Navigate;
}

export interface LibraryDetailProps extends LibraryPageProps {
  readonly itemId: string;
}

export interface LibraryItemView {
  readonly item: LibraryItem;
  readonly versions: readonly LibraryVersion[];
  /** Only bots have one, and only the published definition carries it. */
  readonly avatar: BotAvatar | null;
}

export interface LibraryItemIconProps {
  readonly kind: LibraryKind;
  readonly avatar?: BotAvatar | null;
}

export interface RemoveItemDialogProps {
  readonly client: OrgServerClient;
  readonly orgId: string;
  readonly item: LibraryItem;
  readonly onRemoved: () => void;
  readonly onClose: () => void;
}
