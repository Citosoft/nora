import { readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import { catalogSchema } from "@shared/conversations/catalog";
import type {
  CatalogAccountUpdate,
  CatalogCacheEntry,
  CatalogCacheOptions,
  CatalogFetcher
} from "@main/types/execution/catalogCache.types";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";

const DEFAULT_FRESH_TTL_MS = 5 * 60_000;

const persistedSnapshotSchema = z.object({
  version: z.literal(1),
  entries: z.record(z.string(), catalogSchema)
}).strict();

function cacheKey(kind: string, instanceId: string): string {
  return `${kind}:${instanceId}`;
}

/**
 * Per-(providerKind, instanceId) catalog cache with in-flight deduplication,
 * stale-while-revalidate, explicit invalidation, and optional disk persistence.
 */
export class ProviderCatalogCache {
  private readonly entries = new Map<string, CatalogCacheEntry>();
  private readonly inFlight = new Map<string, Promise<ProviderCatalogResult>>();
  private readonly generations = new Map<string, number>();
  private readonly cachePath: string | null;
  private readonly freshTtlMs: number;
  private readonly now: () => number;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(options: CatalogCacheOptions = {}) {
    this.cachePath = options.cachePath ?? null;
    this.freshTtlMs = options.freshTtlMs ?? DEFAULT_FRESH_TTL_MS;
    this.now = options.now ?? Date.now;
    this.loadFromDisk();
  }

  async get(kind: string, instanceId: string, fetch: CatalogFetcher): Promise<ProviderCatalogResult> {
    const key = cacheKey(kind, instanceId);
    const cached = this.entries.get(key);
    // People sign in outside Nora too, so a remembered signed-out answer is always checked again before it is shown.
    if (cached && cached.catalog.authentication !== "required") {
      const isFresh = cached.at > 0 && this.now() - cached.at < this.freshTtlMs;
      if (!isFresh) {
        // Serve the last-known catalog immediately and refresh in the background.
        void this.startFetch(key, fetch).catch(() => {});
      }
      return { status: "available", catalog: cached.catalog };
    }
    return this.startFetch(key, fetch);
  }

  /** Merges a settled account read into an existing cached catalog so auth/connection icons update immediately. */
  updateAccount(kind: string, instanceId: string, update: CatalogAccountUpdate): void {
    const key = cacheKey(kind, instanceId);
    const cached = this.entries.get(key);
    if (!cached) return;
    const nextCatalog = {
      ...cached.catalog,
      authentication: update.authentication,
      ...(update.connection !== undefined ? { connection: update.connection } : {})
    };
    this.entries.set(key, { catalog: nextCatalog, at: cached.at });
    this.schedulePersist();
  }

  /** Drops one provider instance's cached catalog and invalidates any in-flight fetch for it. */
  invalidate(kind: string, instanceId: string): void {
    const key = cacheKey(kind, instanceId);
    this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
    this.inFlight.delete(key);
    if (this.entries.delete(key)) {
      this.schedulePersist();
    }
  }

  /** Drops all cached catalogs and invalidates every in-flight fetch. */
  invalidateAll(): void {
    for (const key of new Set([...this.entries.keys(), ...this.inFlight.keys()])) {
      this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
    }
    this.inFlight.clear();
    if (this.entries.size > 0) {
      this.entries.clear();
      this.schedulePersist();
    }
  }

  /** Resolves once every disk write scheduled so far has settled. */
  flush(): Promise<void> {
    return this.writeChain;
  }

  private startFetch(key: string, fetch: CatalogFetcher): Promise<ProviderCatalogResult> {
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const generation = this.generations.get(key) ?? 0;
    const work = Promise.resolve().then(() => fetch()).then((result) => {
      if ((this.generations.get(key) ?? 0) === generation && result.status === "available") {
        this.entries.set(key, { catalog: result.catalog, at: this.now() });
        this.schedulePersist();
      }
      return result;
    }).finally(() => {
      if (this.inFlight.get(key) === work) {
        this.inFlight.delete(key);
      }
    });
    this.inFlight.set(key, work);
    return work;
  }

  private loadFromDisk(): void {
    if (!this.cachePath) return;
    try {
      const raw = readFileSync(this.cachePath, "utf8");
      const parsed = persistedSnapshotSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) return;
      for (const [key, catalog] of Object.entries(parsed.data.entries)) {
        // Hydrate as stale (at = 0) so startup serves immediately and revalidates in the background.
        this.entries.set(key, { catalog, at: 0 });
      }
    } catch {
      // Missing or unreadable cache file starts cleanly with an empty cache.
    }
  }

  private schedulePersist(): void {
    if (!this.cachePath) return;
    const targetPath = this.cachePath;
    const snapshot = {
      version: 1 as const,
      entries: Object.fromEntries([...this.entries.entries()].map(([key, entry]) => [key, entry.catalog]))
    };
    const serialized = JSON.stringify(snapshot);
    this.writeChain = this.writeChain.then(async () => {
      await mkdir(dirname(targetPath), { recursive: true, mode: 0o700 });
      const tmpPath = `${targetPath}.${process.pid}.tmp`;
      await writeFile(tmpPath, serialized, { encoding: "utf8", mode: 0o600 });
      await rename(tmpPath, targetPath);
    }).catch(() => {
      // Disk persistence is best-effort; in-memory caching remains authoritative.
    });
  }
}
