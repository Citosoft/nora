import { useCallback, useState } from "react";
import { libraryKindLabel } from "@shared/org-server/activityPresentation";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { canManageLibraryItem } from "@shared/org-server/library";
import { resolveMemberName } from "@shared/org-server/memberPresentation";
import { connectorDisplayName } from "@shared/org-server/policyPresentation";
import type { LibraryVersion } from "@shared/types/org-server/library.types";
import { DataTable } from "@/components/DataTable";
import { FactList } from "@/components/FactList";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import { useLoad } from "@/hooks/useLoad";
import { formatDate, formatDateTime } from "@/logic/dates";
import { loadLibraryItem } from "@/logic/libraryItem";
import type { LibraryDetailProps } from "@/types/library.types";
import type { TableColumn } from "@/types/table.types";
import type { BackLink } from "@/types/ui.types";
import { LibraryItemIcon } from "./LibraryItemIcon";
import { RemoveItemDialog } from "./RemoveItemDialog";

const failureMessage = (error: unknown): string => orgServerFailure(error, "This item could not be loaded.").message;

export function LibraryDetail({ client, detail, itemId, navigate }: LibraryDetailProps) {
  const { org, you, members } = detail;
  const load = useCallback((signal: AbortSignal) => loadLibraryItem(client, org.id, itemId, signal), [client, org.id, itemId]);
  const { state, reload } = useLoad(load, failureMessage);
  const [removing, setRemoving] = useState(false);
  const back: BackLink = { label: "Library", to: { kind: "org", orgId: org.id, page: "library" }, navigate };
  if (state.status === "loading") return <><PageHeader back={back} title="Library item" description="Loading…" /><Skeleton label="Loading library item" /></>;
  if (state.status === "failed") return <><PageHeader back={back} title="Library item" description="" /><LoadFailure message={state.message} onRetry={reload} /></>;

  const { item, versions, avatar } = state.value;
  const publisher = (version: LibraryVersion): string => resolveMemberName(version.publishedBy, members);
  const columns: readonly TableColumn<LibraryVersion>[] = [
    { id: "version", header: "Version", sortValue: (version) => version.version, render: (version) => <strong>{version.version}{version.version === item.latestVersion && <span className="you"> (latest)</span>}</strong> },
    { id: "publisher", header: "Published by", sortValue: publisher, render: publisher },
    { id: "published", header: "Published", sortValue: (version) => Date.parse(version.publishedAt), render: (version) => formatDateTime(version.publishedAt) }
  ];
  return (
    <>
      <PageHeader back={back} title={<span className="item-title"><LibraryItemIcon kind={item.kind} avatar={avatar} />{item.name}</span>} description={item.description}
        actions={canManageLibraryItem(you, item) && <button type="button" className="button danger-outline" onClick={() => setRemoving(true)}>Remove from library</button>} />
      <div className="page-section">
        <FactList facts={[
          { label: "Type", value: libraryKindLabel(item.kind) },
          { label: "Published by", value: resolveMemberName(item.publisherId, members) },
          { label: "First published", value: formatDate(item.createdAt) },
          { label: "Installs", value: item.installCount.toLocaleString() },
          { label: "Connectors it needs", value: item.requirements.connectors.map(connectorDisplayName).join(", ") || "None" }
        ]} />
      </div>
      <section className="page-section">
        <header><div><h2>Versions</h2><p>Members choose when to update from the Nora app.</p></div></header>
        <DataTable label="Versions" rows={versions} rowKey={(version) => String(version.version)} columns={columns} defaultSort={{ columnId: "version", direction: "descending" }} empty={null} />
      </section>
      {removing && <RemoveItemDialog client={client} orgId={org.id} item={item} onRemoved={() => navigate(back.to)} onClose={() => setRemoving(false)} />}
    </>
  );
}
