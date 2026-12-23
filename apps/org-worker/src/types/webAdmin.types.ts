export interface WebAdminDeps {
  readonly clerkPublishableKey: string;
  readonly tokenIssuer: string;
  /** Reads a built file by its URL path. */
  readonly asset: (path: string) => Promise<Response>;
}

export interface WebAdminPage extends WebAdminDeps {
  readonly serverName: string;
  readonly billing: boolean;
}
