import type { ServerLink, ServerOffer } from "@shared/types/remote-access/serverLink.types";

export interface PairOptions {
  readonly service: string;
  readonly code: string;
  readonly offer: () => Promise<ServerOffer>;
  readonly link: (link: ServerLink) => Promise<unknown>;
  readonly fetch: (url: URL, init: { method: "POST"; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<Pick<Response, "ok" | "status" | "json">>;
  readonly wait?: (ms: number) => Promise<unknown>;
}
