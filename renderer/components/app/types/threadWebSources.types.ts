export interface ThreadWebSource {
  /** Normalized http(s) URL, also used as the deduplication key. */
  url: string;
  /** Page title reported by the search tool, or null when only the URL is known. */
  title: string | null;
  /** Hostname without a leading `www.`, for concise display. */
  host: string;
  /** Host plus path/query summary for secondary display. */
  displayUrl: string;
  /** Latest timeline item that surfaced this source. */
  itemId: string;
  createdAt: string;
}

export interface ThreadWebSourcesProps {
  sources: readonly ThreadWebSource[];
  partial: boolean;
}
