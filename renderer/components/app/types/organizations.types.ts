import type { OrgActionInputOf, OrgActionKind } from "@shared/types/org-server/actions.types";
import type { ActivityEvent } from "@shared/types/org-server/activity.types";
import type { OrganizationEvent, OrganizationView, OrganizationViewRequest, OrgRunOutcome, OrgServerView } from "@shared/types/org-server/gateway.types";
import type { LibraryItem, LibraryKind } from "@shared/types/org-server/library.types";
import type { Invite, OrgDetail, OrgMember, OrgSummary } from "@shared/types/org-server/organizations.types";
import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface OrgRef {
  server: string;
  orgId: string;
}

export interface FlattenedOrg {
  server: string;
  serverName: string;
  isNoraCloud: boolean;
  org: OrgSummary;
}

export type OrgViewRequestOutcome =
  | { ok: true; view: OrganizationView }
  | { ok: false; message: string };

export interface OrganizationPortsValue {
  view: OrganizationView | null;
  loading: boolean;
  pending: boolean;
  error: string | null;
  orgs: readonly FlattenedOrg[];
  selected: FlattenedOrg | null;
  selectOrg: (ref: OrgRef | null) => void;
  request: (input: OrganizationViewRequest) => Promise<OrgViewRequestOutcome>;
  run: <K extends OrgActionKind>(server: string, action: OrgActionInputOf<K>) => Promise<OrgRunOutcome<K>>;
  subscribeEvents: (listener: (event: OrganizationEvent) => void) => () => void;
  openSettings: () => void;
}

export interface OrganizationProviderProps {
  openSettings: () => void;
  children: ReactNode;
}

export interface ActiveOrgMembersState {
  org: FlattenedOrg | null;
  members: readonly OrgMember[];
  loading: boolean;
  openSettings: (() => void) | null;
}

export interface HomeOrganizationLibraryCounts {
  total: number;
  bots: number;
  workflows: number;
  apps: number;
}

export interface HomeOrganizationSummary {
  selected: FlattenedOrg;
  orgs: readonly FlattenedOrg[];
  memberCount: number | null;
  libraryCounts: HomeOrganizationLibraryCounts | null;
  recentActivity: readonly PresentedActivityEvent[];
  loading: boolean;
  selectOrg: (ref: OrgRef | null) => void;
  openSettings: () => void;
}

export interface OrganizationDetailState {
  detail: OrgDetail | null;
  invites: readonly Invite[];
  library: readonly LibraryItem[];
  activity: readonly ActivityEvent[];
  activityNextBefore: number | null;
  loading: boolean;
  loadingMoreActivity: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  refreshInvites: () => Promise<void>;
  loadMoreActivity: () => Promise<void>;
}

export type ActivityCategory = "org" | "member" | "invite" | "library" | "approval";

export interface PresentedActivityEvent {
  seq: number;
  at: string;
  category: ActivityCategory;
  summary: string;
  detail: string | null;
}

export interface OrgModalFrameProps {
  open: boolean;
  title: string;
  eyebrow?: string;
  description?: string;
  icon?: LucideIcon;
  busy?: boolean;
  widthClassName?: string;
  onClose: () => void;
  children: ReactNode;
}

export interface OrgOnboardingViewProps {
  isAdmin: boolean;
  pending: boolean;
  onCreateOpen: () => void;
  onAddServer: (address: string) => Promise<string | null>;
  onJoined: () => void;
}

export interface OrgCreateDialogProps {
  open: boolean;
  servers: readonly OrgServerView[];
  defaultServer: string;
  onClose: () => void;
  onCreated: (ref: OrgRef) => void;
}

export interface OrgJoinDialogProps {
  open: boolean;
  onClose: () => void;
  onAccepted: () => void;
}

export interface OrgMembersPanelProps {
  selected: FlattenedOrg;
  detail: OrgDetail;
  invites: readonly Invite[];
  onChanged: () => Promise<void>;
  onLeft: () => void;
}

export interface OrgLibraryPanelProps {
  selected: FlattenedOrg;
  detail: OrgDetail;
  items: readonly LibraryItem[];
  onRefresh: () => Promise<void>;
}

export interface OrgPublishDialogProps {
  open: boolean;
  selected: FlattenedOrg;
  existingItems: readonly LibraryItem[];
  onClose: () => void;
  onPublished: () => Promise<void>;
}

export interface OrgInstallDialogProps {
  selected: FlattenedOrg;
  item: LibraryItem;
  onClose: () => void;
  onInstalled: () => Promise<void>;
}

export interface OrgActivityPanelProps {
  events: readonly ActivityEvent[];
  members: readonly OrgMember[];
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => Promise<void>;
}

export interface OrgServersPanelProps {
  servers: readonly OrgServerView[];
  pending: boolean;
  onAddServer: (address: string) => Promise<string | null>;
  onRemoveServer: (origin: string) => Promise<string | null>;
  onRefresh: () => Promise<void>;
}

export interface OrgGovernancePanelProps {
  selected: FlattenedOrg;
  detail: OrgDetail;
}

export type OrgSettingsTab = "library" | "members" | "insights" | "governance" | "activity" | "servers";
export type OrgLibraryFilter = "all" | LibraryKind;

export interface RoleOptionMeta {
  value: OrgRole;
  label: string;
  description: string;
}

export type UsageRangeDays = 7 | 30 | 90;

export interface UsageDayPoint {
  day: string;
  runs: number;
  failedRuns: number;
  activeMembers: number;
}

export type OrgUsageSummaryState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; summary: UsageSummary };

export interface OrgInsightsPanelProps {
  selected: FlattenedOrg;
}

/** One row of a ranked breakdown: a label, its share of the largest row, and the figures beside it. */
export interface UsageRankedRow {
  key: string;
  label: ReactNode;
  value: number;
  valueLabel: string;
  detail?: string;
}
