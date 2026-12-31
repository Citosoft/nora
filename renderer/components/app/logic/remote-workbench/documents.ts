import type { RemoteBench, RemoteDocument, RemoteFileDocument } from "@/components/app/types/remoteWorkbench.types";
import type { RemoteFileContent } from "@shared/types/remote-access/workbench.types";

export const documentId = (kind: RemoteDocument["kind"], checkoutPath: string | null, path: string, commit: string | null = null): string =>
  JSON.stringify([kind, checkoutPath, path, commit]);

export function isEdited(document: RemoteDocument): boolean {
  return document.kind === "file" && document.content?.kind === "text" && document.draft !== document.content.text;
}

/** The file as just read. Text edited here is kept, along with the version it started from, so saving it can still tell it has changed. */
export function withContent(document: RemoteFileDocument, content: RemoteFileContent): RemoteFileDocument {
  if (isEdited(document)) return document;
  return { ...document, content, draft: content.kind === "text" ? content.text : "", error: null };
}

/** The document to show once this one is closed: its right neighbour, else its left. */
export function withoutDocument(bench: RemoteBench, id: string): Pick<RemoteBench, "documents" | "activeDocumentId"> {
  const index = bench.documents.findIndex((document) => document.id === id);
  const documents = bench.documents.filter((document) => document.id !== id);
  return { documents, activeDocumentId: bench.activeDocumentId === id ? (documents[index] ?? documents[index - 1])?.id ?? null : bench.activeDocumentId };
}

export function activeFilePath({ documents, activeDocumentId }: Pick<RemoteBench, "documents" | "activeDocumentId">): string | null {
  return documents.find((document) => document.id === activeDocumentId)?.path ?? null;
}

/** Names an editor's unsaved text apart from this computer's files and those of other computers. */
export const draftKey = (runtimeId: string, workspaceId: string, id: string): { projectId: string; path: string } => ({ projectId: `${runtimeId}:${workspaceId}`, path: id });
