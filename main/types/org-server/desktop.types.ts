import type { AccountRuntime } from "@main/types/account/runtime.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";

export interface DesktopOrganizationsOptions {
  /** State directory; self-hosted servers are remembered in `org-servers.json`. */
  directory: string;
  account: Pick<AccountRuntime, "session" | "sessionToken">;
  onChanged(view: OrganizationView): void;
  onEvent(event: OrganizationEvent): void;
}
