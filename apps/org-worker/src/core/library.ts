import { ORG_LIMITS } from "@shared/org-server/constants";
import { libraryKindSchema, libraryRequirementsSchema } from "@shared/org-server/library";
import { roleAllows } from "@shared/org-server/roles";
import { appendActivity } from "./activity";
import { getBlob, putBlob } from "./blobs";
import { nowIso, type OrgContext } from "./context";
import { requireMember, requirePermission } from "./members";
import { OrgFailure } from "./orgFailure";
import { integer, jsonColumn, nullableInteger, text } from "./rows";
import type { LibraryItem, LibraryVersion } from "@shared/types/org-server/library.types";
import type { Actor, SqlRow } from "../types/core.types";
import type { PublishInput } from "../types/operations.types";

const ITEM_SELECT = `SELECT i.*,
  (SELECT version FROM installs WHERE item_id = i.id AND user_id = ?) AS installed_version,
  (SELECT COUNT(*) FROM installs WHERE item_id = i.id) AS install_count
  FROM library_items i`;

function toItem(row: SqlRow): LibraryItem {
  return {
    id: text(row, "id"),
    kind: libraryKindSchema.parse(text(row, "kind")),
    name: text(row, "name"),
    description: text(row, "description"),
    publisherId: text(row, "publisher_id"),
    latestVersion: integer(row, "latest_version"),
    requirements: jsonColumn(row, "requirements_json", libraryRequirementsSchema),
    createdAt: text(row, "created_at"),
    updatedAt: text(row, "updated_at"),
    installedVersion: nullableInteger(row, "installed_version"),
    installCount: integer(row, "install_count")
  };
}

function toVersion(row: SqlRow): LibraryVersion {
  return {
    itemId: text(row, "item_id"),
    version: integer(row, "version"),
    contentHash: text(row, "content_hash"),
    publishedBy: text(row, "published_by"),
    publishedAt: text(row, "published_at")
  };
}

function findItem(context: OrgContext, actor: Actor, itemId: string): LibraryItem | null {
  const row = context.db.all(`${ITEM_SELECT} WHERE i.id = ?`, actor.userId, itemId)[0];
  return row === undefined ? null : toItem(row);
}

function requireItem(context: OrgContext, actor: Actor, itemId: string): LibraryItem {
  const item = findItem(context, actor, itemId);
  if (item === null) throw new OrgFailure("not-found", "Library item not found.");
  return item;
}

export function listLibrary(context: OrgContext, actor: Actor): LibraryItem[] {
  requireMember(context, actor);
  return context.db.all(`${ITEM_SELECT} ORDER BY i.updated_at DESC`, actor.userId).map(toItem);
}

export function libraryItem(context: OrgContext, actor: Actor, itemId: string): { item: LibraryItem; versions: LibraryVersion[] } {
  requireMember(context, actor);
  const item = requireItem(context, actor, itemId);
  const versions = context.db.all("SELECT * FROM library_versions WHERE item_id = ? ORDER BY version DESC", itemId).map(toVersion);
  return { item, versions };
}

/** Resolves one version for installing; the caller loads the body by its content hash. */
export function libraryVersion(context: OrgContext, actor: Actor, itemId: string, version: number): { item: LibraryItem; version: LibraryVersion } {
  requireMember(context, actor);
  const item = requireItem(context, actor, itemId);
  const row = context.db.all("SELECT * FROM library_versions WHERE item_id = ? AND version = ?", itemId, version)[0];
  if (row === undefined) throw new OrgFailure("not-found", "Version not found.");
  return { item, version: toVersion(row) };
}

/** A version with its definition body, for installing. */
export function libraryVersionBody(context: OrgContext, actor: Actor, itemId: string, version: number):
  { item: LibraryItem; version: LibraryVersion; body: string } {
  const resolved = libraryVersion(context, actor, itemId, version);
  const body = getBlob(context, resolved.version.contentHash);
  if (body === null) throw new OrgFailure("internal", "This version's definition is missing.");
  return { ...resolved, body };
}

export function publishLibraryItem(context: OrgContext, actor: Actor, input: PublishInput): { item: LibraryItem; version: LibraryVersion } {
  const { member } = requirePermission(context, actor, "library.publish");
  const publishedAt = nowIso(context);
  let itemId: string;
  let version: number;

  if (input.itemId === undefined) {
    const count = integer(context.db.all("SELECT COUNT(*) AS count FROM library_items")[0] ?? { count: 0 }, "count");
    if (count >= ORG_LIMITS.libraryItemsPerOrg) throw new OrgFailure("quota", "This organisation's library is full.");
    itemId = context.ids.next("lib");
    version = 1;
    context.db.run(`INSERT INTO library_items (id, kind, name, description, publisher_id, latest_version, requirements_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, itemId, input.kind, input.name, input.description, actor.userId, version,
    JSON.stringify(input.requirements), publishedAt, publishedAt);
  } else {
    const existing = requireItem(context, actor, input.itemId);
    if (existing.publisherId !== actor.userId && !roleAllows(member.role, "library.moderate")) {
      throw new OrgFailure("forbidden", "Only the publisher or an admin can publish a new version.");
    }
    if (existing.kind !== input.kind) throw new OrgFailure("invalid", "A new version must be the same kind of item.");
    itemId = existing.id;
    version = existing.latestVersion + 1;
    context.db.run(`UPDATE library_items SET name = ?, description = ?, latest_version = ?, requirements_json = ?, updated_at = ?
      WHERE id = ?`, input.name, input.description, version, JSON.stringify(input.requirements), publishedAt, itemId);
  }

  putBlob(context, input.contentHash, input.body);
  context.db.run("INSERT INTO library_versions (item_id, version, content_hash, published_by, published_at) VALUES (?, ?, ?, ?, ?)",
    itemId, version, input.contentHash, actor.userId, publishedAt);
  appendActivity(context, actor.userId, { kind: "library.published", itemId, itemKind: input.kind, name: input.name, version });
  context.effects.events.push({ type: "library-changed", itemId });
  return libraryVersion(context, actor, itemId, version);
}

export function recordInstall(context: OrgContext, actor: Actor, itemId: string, version: number): LibraryItem {
  const resolved = libraryVersion(context, actor, itemId, version);
  context.db.run(`INSERT INTO installs (item_id, user_id, version, installed_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (item_id, user_id) DO UPDATE SET version = excluded.version, installed_at = excluded.installed_at`,
  itemId, actor.userId, version, nowIso(context));
  appendActivity(context, actor.userId, { kind: "library.installed", itemId, itemKind: resolved.item.kind, name: resolved.item.name, version });
  return requireItem(context, actor, itemId);
}

export function removeLibraryItem(context: OrgContext, actor: Actor, itemId: string): void {
  const { member } = requireMember(context, actor);
  const item = requireItem(context, actor, itemId);
  if (item.publisherId !== actor.userId && !roleAllows(member.role, "library.moderate")) {
    throw new OrgFailure("forbidden", "Only the publisher or an admin can remove this item.");
  }
  context.db.run("DELETE FROM installs WHERE item_id = ?", itemId);
  context.db.run("DELETE FROM library_versions WHERE item_id = ?", itemId);
  context.db.run("DELETE FROM library_items WHERE id = ?", itemId);
  context.db.run("DELETE FROM blobs WHERE content_hash NOT IN (SELECT content_hash FROM library_versions)");
  appendActivity(context, actor.userId, { kind: "library.removed", itemId, itemKind: item.kind, name: item.name });
  context.effects.events.push({ type: "library-changed", itemId });
}
