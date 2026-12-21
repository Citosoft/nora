/** A group of services that share one OAuth client Nora can supply, so people sign in without registering an app of their own. */
export interface BundledClientFamily { id: string; matches(url: string): boolean; }
/** The client details Nora supplies, read from the build's configuration in main; the secret never reaches the window. */
export interface BundledOAuthClient { clientId: string; clientSecret: string; }
