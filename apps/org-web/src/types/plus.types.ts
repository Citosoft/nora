import type { ReactNode } from "react";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { PlusBilling } from "@shared/types/org-server/billing.types";
import type { BotAvatar } from "@shared/types/bots/bots.types";
import type { BillingActionId, BillingSummary } from "./billing.types";

/** The status is null when there is nothing to say yet, as before subscribing. */
export type PlusSummary = Omit<BillingSummary, "status"> & { readonly status: string | null };

export interface PlusScreenProps {
  readonly client: OrgServerClient;
  readonly accountMenu: ReactNode;
}

export interface PlusPageProps {
  /** Nothing before signing in. */
  readonly accountMenu?: ReactNode;
  /** The plan, or signing in to get it. */
  readonly children: ReactNode;
}

export interface PlusPlanProps {
  readonly plan: PlusBilling;
  readonly summary: PlusSummary;
  /** Paid, but not yet confirmed by the payment provider. */
  readonly confirming: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onOpen: (id: BillingActionId) => void;
  readonly onCheck: () => void;
}

export interface PlusQuestion {
  readonly question: string;
  readonly answer: string;
}

/** A made-up bot at work, to show what a server does while a computer is off. */
export interface ExampleBot {
  readonly name: string;
  readonly work: string;
  readonly avatar: BotAvatar;
}
