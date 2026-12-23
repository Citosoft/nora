import { useCallback, useState } from "react";
import { libraryKindLabel } from "@shared/org-server/activityPresentation";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import { canManageLibraryItem, LIBRARY_KINDS } from "@shared/org-server/library";
import { resolveMemberName } from "@shared/org-server/memberPresentation";
import type { LibraryItem, LibraryKind } from "@shared/types/org-server/library.types";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { LoadFailure } from "@/components/LoadFailure";
import { PageHeader } from "@/components/PageHeader";
import { RouteLink } from "@/components/RouteLink";
import { RowMenu } from "@/components/RowMenu";
import { SelectField } from "@/components/SelectField";
import { Skeleton } from "@/components/Skeleton";
import { useLoad } from "@/hooks/useLoad";
import { formatDate } from "@/logic/dates";
import type { LibraryPageProps } from "@/types/library.types";
import type { TableColumn } from "@/types/table.types";
import type { SelectOption } from "@/types/ui.types";
import { LibraryItemIcon } from "./LibraryItemIcon";
import { RemoveItemDialog } from "./RemoveItemDialog";

const ANY = "any";
const KIND_OPTIONS: readonly SelectOption<LibraryKind | typeof ANY>[] = [
  { value: ANY, label: "All types" }, ...LIBRARY_KINDS.map((value) => ({ value, label: `${libraryKindLabel(value)}s` }))];
const failureMessage = (error: unknown): string => orgServerFailure(error, "The library could not be loaded.").message;

export function LibraryList({ client, detail, navigate }: LibraryPageProps) {
  const { org, you, members } = detail;
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "list-library", orgId: org.id }, signal), [client, org.id]);
  const { state, reload } = useLoad(load, failureMessage);
  const [kind, setKind] = useState<LibraryKind | typeof ANY>(ANY);
  const [removing, setRemoving] = useState<LibraryItem | null>(null);
  const publisher = (item: LibraryItem): string => resolveMemberName(item.publisherId, members);
  const columns: readonly TableColumn<LibraryItem>[] = [
    { id: "name", header: "Name", sortValue: (item) => item.name, render: (item) => (
      <RouteLink to={{ kind: "org", orgId: org.id, page: "library", itemId: item.id }} navigate={navigate} className="identity row-link">
        <LibraryItemIcon kind={item.kind} /><span className="two-lines"><strong>{item.name}</strong>{item.description && <small>{item.description}</small>}</span>
      </RouteLink>
    ) },
    { id: "kind", header: "Type", sortValue: (item) => libraryKindLabel(item.kind), render: (item) => libraryKindLabel(item.kind) },
    { id: "publisher", header: "Published by", sortValue: publisher, render: publisher },
    { id: "version", header: "Version", align: "end", sortValue: (item) => item.latestVersion, render: (item) => item.latestVersion },
    { id: "installs", header: "Installs", align: "end", sortValue: (item) => item.installCount, render: (item) => item.installCount.toLocaleString() },
    { id: "updated", header: "Updated", sortValue: (item) => Date.parse(item.updatedAt), render: (item) => formatDate(item.updatedAt) }
  ];
  const items = state.status === "ready" ? state.value.items : [];

  return (
    <>
      <PageHeader title="Library" description={`Bots, workflows and apps shared across ${org.name}. Publish and install them from the Nora app.`} />
      {state.status === "loading" && <Skeleton label="Loading library" />}
      {state.status === "failed" && <LoadFailure message={state.message} onRetry={reload} />}
      {state.status === "ready" && (
        <DataTable label="Library" rows={kind === ANY ? items : items.filter((item) => item.kind === kind)} rowKey={(item) => item.id} columns={columns}
          searchText={(item) => `${item.name} ${item.description} ${publisher(item)}`} searchLabel="Search the library"
          defaultSort={{ columnId: "updated", direction: "descending" }}
          filters={<SelectField label="Type" value={kind} options={KIND_OPTIONS} onChange={setKind} />}
          empty={items.length > 0
            ? <EmptyState title="Nothing of this type yet" description="Other types have been published." action={<button type="button" className="button" onClick={() => setKind(ANY)}>Show all types</button>} />
            : <EmptyState title="The library is empty" description="Owners, admins and builders can publish a bot, workflow or app from the Nora app." />}
          actions={(item) => canManageLibraryItem(you, item) && <RowMenu label={`Actions for ${item.name}`} disabled={false} items={[{ label: "Remove from library", danger: true, onSelect: () => setRemoving(item) }]} />} />
      )}
      {removing && <RemoveItemDialog client={client} orgId={org.id} item={removing} onRemoved={() => { setRemoving(null); reload(); }} onClose={() => setRemoving(null)} />}
    </>
  );
}
