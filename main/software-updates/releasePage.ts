import type { ReadPage, ResolvePublishedVersion } from "@main/types/software-updates/service.types";

const PAGE_TIMEOUT_MS = 8_000;

const fetchPage: ReadPage = async (url, signal) => {
  const response = await fetch(url, { signal });
  if (!response.ok) { await response.body?.cancel(); return null; }
  return { address: response.url, text: () => response.text(), close: async () => { await response.body?.cancel(); } };
};

/** Reads the newest version from where a provider outside npm publishes it; any failure resolves to `null`. */
export function createReleasePageReader(readPage: ReadPage = fetchPage): ResolvePublishedVersion {
  return async ({ url, pattern, from }) => {
    try {
      const page = await readPage(url, AbortSignal.timeout(PAGE_TIMEOUT_MS));
      if (!page) return null;
      if (from === "text") return pattern.exec(await page.text())?.[1] ?? null;
      await page.close();
      return pattern.exec(page.address)?.[1] ?? null;
    } catch {
      return null;
    }
  };
}
