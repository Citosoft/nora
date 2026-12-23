import type { OrgPageProps } from "@/types/org.types";
import { LibraryDetail } from "./LibraryDetail";
import { LibraryList } from "./LibraryList";

export function LibraryPage({ client, detail, itemId, navigate }: OrgPageProps) {
  return itemId
    ? <LibraryDetail key={itemId} client={client} detail={detail} itemId={itemId} navigate={navigate} />
    : <LibraryList client={client} detail={detail} navigate={navigate} />;
}
