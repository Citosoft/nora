import type { ProviderConnectionKind } from "@shared/types/provider/account.types";
import type { ProviderCatalog, ProviderCatalogResult } from "@shared/types/provider/catalog.types";

export interface CatalogCacheOptions {
  /** Optional JSON file path for persisting last-known catalogs across restarts. */
  cachePath?: string;
  /** How long a catalog stays fresh before a background refresh is triggered (default 5 minutes). */
  freshTtlMs?: number;
  now?: () => number;
}

export interface CatalogCacheEntry {
  catalog: ProviderCatalog;
  /** Epoch ms when fetched in this session; 0 means hydrated from disk (stale-while-revalidate). */
  at: number;
}

export interface CatalogAccountUpdate {
  connection?: ProviderConnectionKind;
  authentication: ProviderCatalog["authentication"];
}

export type CatalogFetcher = () => Promise<ProviderCatalogResult>;
