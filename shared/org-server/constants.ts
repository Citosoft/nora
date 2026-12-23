/**
 * Constants for Nora org servers: the hosted Nora Cloud server and self-hosted servers run the same `org-worker`
 * build. Sign-in is always Nora's own (Clerk via `remote-api`); the org server owns organisations, members, roles,
 * invites, the shared library, approvals and activity. Keep this file free of Node, Electron and React imports so
 * both Workers and the desktop can bundle it.
 */
export const NORA_CLOUD_ORG_SERVER_URL = "https://teams.withnora.run";

/**
 * Invites are web links served by the org server itself (`<server>/join/<orgId>/<code>`), so the link's own address
 * says which server it is for. The page opens the app with the equivalent `nora://join` link or offers the download.
 */
export const ORG_SERVER_JOIN_PATH = "/join";
export const ORG_SERVER_APPROVE_PATH = "/approve";
export const ORG_SERVER_THREAD_PATH = "/thread";
export const INVITE_APP_LINK_PREFIX = "nora://join";
export const APPROVE_APP_LINK_PREFIX = "nora://approve";
export const THREAD_APP_LINK_PREFIX = "nora://thread";
export const NORA_DOWNLOAD_URL = "https://www.withnora.run";

/** `remote-api` issues server tokens and publishes the keys that verify them. */
export const SERVER_TOKEN_ISSUER = "https://remote-api.withnora.run";
export const SERVER_TOKEN_JWKS_PATH = "/.well-known/jwks.json";
export const SERVER_TOKEN_JWKS_URL = `${SERVER_TOKEN_ISSUER}${SERVER_TOKEN_JWKS_PATH}`;
export const SERVER_TOKEN_ROUTE = "/v1/server-tokens";
/** `typ` header and claim so a server token can never be confused with another JWT signed elsewhere. */
export const SERVER_TOKEN_TYPE = "nora-server+jwt";

export const SERVER_TOKEN_LIMITS = Object.freeze({
  /**
   * Hours rather than minutes so a short sign-in outage does not lock members out of a healthy server. The token only
   * proves identity; membership is checked by the org server on every request, so removals still apply immediately.
   */
  lifetimeSeconds: 6 * 60 * 60,
  /** The desktop refreshes a token once less than this much lifetime remains. */
  refreshBeforeExpirySeconds: 60 * 60,
  /** Tokens issued to a web page are short-lived: a page is easier to compromise and can simply ask again. */
  browserLifetimeSeconds: 10 * 60,
  browserRefreshBeforeExpirySeconds: 2 * 60,
  /** Allowed clock difference between issuer and verifier. */
  clockSkewSeconds: 60,
  maxTokenLength: 4096
});

/** Discovery document every org server serves, so the desktop can check a URL before connecting to it. */
export const ORG_SERVER_DISCOVERY_PATH = "/.well-known/nora-server";
export const ORG_SERVER_PROTOCOL_VERSION = 1;

export const ORG_LIMITS = Object.freeze({
  orgNameMaxLength: 80,
  orgsPerUser: 20,
  membersPerOrg: 500,
  activeInvitesPerOrg: 50,
  inviteMaxUses: 500,
  inviteMaxLifetimeHours: 24 * 30,
  libraryItemsPerOrg: 500,
  libraryNameMaxLength: 120,
  libraryDescriptionMaxLength: 2000,
  /** Serialised definition size. Bodies live in the org's own storage, so this bounds one row. */
  libraryDefinitionMaxBytes: 256 * 1024,
  approvalTitleMaxLength: 160,
  approvalMessageMaxLength: 16_000,
  approvalCommentMaxLength: 2000,
  approvalMaxAttachments: 5,
  approvalAttachmentTitleMaxLength: 160,
  approvalAttachmentContentMaxLength: 24_000,
  approvalAttachmentPathMaxLength: 260,
  approvalLinkUrlMaxLength: 2000,
  approvalMaxLifetimeHours: 24 * 14,
  pendingApprovalsPerOrg: 200,
  policyMaxRules: 100,
  policyReasonMaxLength: 240,
  policyPatternMaxLength: 120,
  webhookUrlMaxLength: 2000,
  activityPageMaxSize: 100,
  /** Sized with the per-record limits so a worst-case batch (about 230 KB) stays under `requestBodyMaxBytes`. */
  usageBatchMaxSize: 50,
  usageToolsPerRecord: 20,
  usageToolNameMaxLength: 120,
  usageSummaryMaxLength: 160,
  /** Usage records older than this are refused and pruned, which bounds each org's storage. */
  usageRetentionDays: 400,
  /** Longest range one usage summary covers. */
  usageSummaryMaxDays: 366,
  sharedThreadsPerOrg: 500,
  sharedThreadTitleMaxLength: 160,
  sharedThreadParticipantsMax: 50,
  sharedThreadMessageBodyMaxLength: 32_000,
  sharedThreadBatchMaxMessages: 50,
  sharedThreadAuthorNameMaxLength: 120,
  sharedThreadClientMsgIdMaxLength: 128,
  sharedThreadBotNameMaxLength: 120,
  sharedThreadPageMaxSize: 200,
  requestBodyMaxBytes: 300 * 1024
});
