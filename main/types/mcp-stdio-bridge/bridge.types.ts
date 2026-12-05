import type { Readable, Writable } from "node:stream";

/** Where the bridge forwards stdio MCP traffic: a loopback streamable HTTP endpoint and its bearer token. */
export interface McpStdioBridgeTarget {
  url: string;
  token: string;
}

export interface McpStdioBridgeOptions extends McpStdioBridgeTarget {
  /** Defaults to the process's own stdio; tests pass in-memory streams. */
  stdin?: Readable;
  stdout?: Writable;
  /** Diagnostics only; never written to stdout, which carries MCP messages. */
  log?: (message: string) => void;
}

/**
 * How a runtime starts the bridge as a stdio MCP server. The token travels in `env`, never `args`, so it does not show
 * up in process listings.
 */
export interface McpStdioBridgeLaunch {
  command: string;
  args: string[];
  env: Readonly<Record<string, string>>;
}
