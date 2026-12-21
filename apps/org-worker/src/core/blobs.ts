import type { OrgContext } from "./context";

/**
 * Content-addressed definition bodies kept in the org's own database for now. Writing is idempotent because the key
 * is the body's hash. A blob store outside the database (R2, S3, disk) can replace this without touching versions.
 */
export function putBlob(context: OrgContext, contentHash: string, body: string): void {
  context.db.run("INSERT INTO blobs (content_hash, body) VALUES (?, ?) ON CONFLICT (content_hash) DO NOTHING", contentHash, body);
}

export function getBlob(context: OrgContext, contentHash: string): string | null {
  const body = context.db.all("SELECT body FROM blobs WHERE content_hash = ?", contentHash)[0]?.["body"];
  return typeof body === "string" ? body : null;
}
