import { MAIL_URLS } from "./mail";
import type { ConnectorGalleryCategory, ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";
import { bundledFamilyFor, hasBundledClient } from "@shared/connectors/bundledClients";
import type { McpServerLogo } from "@shared/types/provider/mcp.types";

const domain = (name: string) => ({ kind: "domain" as const, domain: name });
/** Their sign-in servers advertise no dynamic client registration (checked against each server's OAuth metadata), so the user registers an app first. */
const GITHUB_SETUP = { url: "https://github.com/settings/applications/new",
  note: "GitHub's server does not register clients automatically; create an OAuth app in your GitHub developer settings and paste its client ID and secret." };
const ASANA_SETUP = { url: "https://developers.asana.com/docs/using-asanas-mcp-server",
  note: "Asana's server does not register clients automatically; create an app in the Asana developer console as its MCP guide describes and paste its client ID and secret." };
const RENDER_SETUP = { url: "https://render.com/docs/mcp-server",
  note: "Render's sign-in server does not register clients automatically; follow Render's MCP guide to set up access." };
const GOOGLE_SETUP = { url: "https://developers.google.com/workspace/guides/configure-mcp-servers",
  note: "Google's Workspace servers need an OAuth client from your own Google Cloud project with the matching API enabled; create one marked for an AI-powered agent and paste its ID and secret." };

/**
 * Google's Workspace servers answer the handshake and tool listing without credentials and refuse only tool calls (checked
 * against each), so connecting never raises the challenge that starts sign-in; it is started from their OAuth metadata instead.
 */
const GOOGLE = { registration: "client" as const, setup: GOOGLE_SETUP, unchallengedSignIn: true };
const googleScope = (...names: readonly string[]): string => names.map((name) => `https://www.googleapis.com/auth/${name}`).join(" ");

/**
 * Each Google server advertises every scope its tools accept, broad and restricted ones included, so an unpinned sign-in asks for
 * all of them. These are the narrowest sets that still cover each server's tools (from Google's MCP tool references): one scope
 * accepted by every tool where one exists, and read-only plus app-created-file access for Drive rather than all of Drive.
 */
const GOOGLE_SCOPES = {
  // gmail.modify is the narrowest scope `forward` accepts and also covers reading, drafting, sending, labels, trash and spam;
  // `create_filter` accepts only filter or basic-settings scopes, and gmail.settings.filters is the narrower of the two.
  gmail: googleScope("gmail.modify", "gmail.settings.filters"),
  calendar: googleScope("calendar.events", "calendar.calendarlist.readonly"),
  drive: googleScope("drive.readonly", "drive.file"),
  docs: googleScope("documents"),
  sheets: googleScope("spreadsheets"),
  slides: googleScope("presentations"),
  chat: googleScope("chat.messages.readonly", "chat.messages.create", "chat.messages.reactions.create", "chat.spaces.readonly",
    "chat.spaces.create", "chat.memberships", "chat.users.readstate", "chat.users.spacesettings")
} as const;

/**
 * Official hosted MCP servers and mail tools served locally by Nora.
 */
export const CONNECTOR_GALLERY: readonly ConnectorGalleryEntry[] = [
  { id: "fastmail", name: "Fastmail", summary: "Connect to Fastmail and choose read-only access during sign-in.", url: MAIL_URLS.fastmail, category: "email", logo: domain("fastmail.com"), registration: "dynamic", scope: "https://www.fastmail.com/dev/mcp offline_access" },
  { id: "microsoft", name: "Outlook / Microsoft 365", summary: "Read recent Outlook inbox messages from a personal or work account.", url: MAIL_URLS.microsoft, category: "email", logo: domain("outlook.com"), registration: "local" },
  { id: "apple-mail", name: "Apple Mail", summary: "Read recent inbox messages from Mail on this Mac.", url: MAIL_URLS.apple, category: "email", logo: domain("apple.com"), registration: "local" },
  { id: "imap", name: "IMAP", summary: "Read IMAP mail over TLS and optionally send via SMTP with approval.", url: MAIL_URLS.imap, category: "email", logo: domain("imap.org"), registration: "local" },
  { id: "gmail", name: "Gmail", summary: "Read, search, draft and send mail.", url: "https://gmailmcp.googleapis.com/mcp/v1", category: "email", logo: domain("gmail.com"), ...GOOGLE, scope: GOOGLE_SCOPES.gmail },
  { id: "google-calendar", name: "Google Calendar", summary: "Events, availability and invitations.", url: "https://calendarmcp.googleapis.com/mcp/v1", category: "calendar", logo: domain("calendar.google.com"), ...GOOGLE, scope: GOOGLE_SCOPES.calendar },
  { id: "google-drive", name: "Google Drive", summary: "Find and read files, and create or change the ones Nora makes.", url: "https://drivemcp.googleapis.com/mcp/v1", category: "documents", logo: domain("drive.google.com"), ...GOOGLE, scope: GOOGLE_SCOPES.drive },
  { id: "google-docs", name: "Google Docs", summary: "Read and write documents.", url: "https://docsmcp.googleapis.com/mcp/v1", category: "documents", logo: domain("docs.google.com"), ...GOOGLE, scope: GOOGLE_SCOPES.docs },
  { id: "google-sheets", name: "Google Sheets", summary: "Read and update spreadsheets.", url: "https://sheetsmcp.googleapis.com/mcp/v1", category: "documents", logo: domain("sheets.google.com"), ...GOOGLE, scope: GOOGLE_SCOPES.sheets },
  { id: "google-slides", name: "Google Slides", summary: "Read and build presentations.", url: "https://slidesmcp.googleapis.com/mcp/v1", category: "documents", logo: domain("slides.google.com"), ...GOOGLE, scope: GOOGLE_SCOPES.slides },
  { id: "google-chat", name: "Google Chat", summary: "Spaces, messages and threads.", url: "https://chatmcp.googleapis.com/mcp/v1", category: "chat", logo: domain("chat.google.com"), ...GOOGLE, scope: GOOGLE_SCOPES.chat },
  { id: "slack", name: "Slack", summary: "Search and send messages, canvases and lists.", url: "https://mcp.slack.com/mcp", category: "chat", logo: domain("slack.com"), registration: "client",
    setup: { url: "https://api.slack.com/apps", note: "Slack needs a Slack app of your own (directory-listed or internal) with the MCP user scopes; paste its client ID and secret." } },
  { id: "notion", name: "Notion", summary: "Pages, databases and comments.", url: "https://mcp.notion.com/mcp", category: "documents", logo: domain("notion.so"), registration: "dynamic" },
  { id: "airtable", name: "Airtable", summary: "Bases, tables, records and views.", url: "https://mcp.airtable.com/mcp", category: "documents", logo: domain("airtable.com"), registration: "dynamic" },
  { id: "fireflies", name: "Fireflies.ai", summary: "Meeting transcripts, summaries and action items.", url: "https://api.fireflies.ai/mcp", category: "documents", logo: domain("fireflies.ai"), registration: "dynamic" },
  { id: "box", name: "Box", summary: "Files, folders and Box AI search.", url: "https://mcp.box.com", category: "documents", logo: domain("box.com"), registration: "client",
    setup: { url: "https://developer.box.com/guides/box-mcp/remote/", note: "Box needs integration credentials created in the Box Admin Console under Integrations → Box MCP server; paste its client ID and secret." } },
  { id: "linear", name: "Linear", summary: "Issues, projects and cycles.", url: "https://mcp.linear.app/mcp", category: "projects", logo: domain("linear.app"), registration: "dynamic" },
  { id: "atlassian", name: "Jira & Confluence", summary: "Atlassian issues, boards and pages.", url: "https://mcp.atlassian.com/v2/mcp", category: "projects", logo: domain("atlassian.com"), registration: "dynamic" },
  { id: "asana", name: "Asana", summary: "Tasks, projects and goals.", url: "https://mcp.asana.com/v2/mcp", category: "projects", logo: domain("asana.com"), registration: "client", setup: ASANA_SETUP },
  { id: "monday", name: "monday.com", summary: "Boards, items and updates.", url: "https://mcp.monday.com/mcp", category: "projects", logo: domain("monday.com"), registration: "dynamic" },
  { id: "clickup", name: "ClickUp", summary: "Tasks, lists, docs and sprints.", url: "https://mcp.clickup.com/mcp", category: "projects", logo: domain("clickup.com"), registration: "dynamic" },
  { id: "hubspot", name: "HubSpot", summary: "Contacts, companies, deals and tickets.", url: "https://mcp.hubspot.com", category: "crm", logo: domain("hubspot.com"), registration: "client",
    setup: { url: "https://developers.hubspot.com/docs/apps/developer-platform/build-apps/integrate-with-the-remote-hubspot-mcp-server", note: "HubSpot needs an MCP auth app created under Development → MCP Auth Apps; paste its client ID and secret." } },
  { id: "intercom", name: "Intercom", summary: "Conversations, contacts and articles.", url: "https://mcp.intercom.com/mcp", category: "support", logo: domain("intercom.com"), registration: "dynamic" },
  { id: "stripe", name: "Stripe", summary: "Customers, payments, invoices and subscriptions.", url: "https://mcp.stripe.com", category: "finance", logo: domain("stripe.com"), registration: "dynamic" },
  { id: "square", name: "Square", summary: "Payments, catalog, orders and merchant data.", url: "https://mcp.squareup.com/mcp", category: "finance", logo: domain("squareup.com"), registration: "dynamic" },
  { id: "posthog", name: "PostHog", summary: "Product analytics, feature flags, experiments and errors.", url: "https://mcp.posthog.com/mcp", category: "analytics", logo: domain("posthog.com"), registration: "dynamic" },
  { id: "github", name: "GitHub", summary: "Repositories, issues and pull requests.", url: "https://api.githubcopilot.com/mcp/", category: "engineering", logo: domain("github.com"), registration: "client", setup: GITHUB_SETUP },
  { id: "gitlab", name: "GitLab", summary: "Repositories, merge requests, issues and pipelines.", url: "https://gitlab.com/api/v4/mcp", category: "engineering", logo: domain("gitlab.com"), registration: "dynamic" },
  { id: "sentry", name: "Sentry", summary: "Errors, issues and releases.", url: "https://mcp.sentry.dev/mcp", category: "engineering", logo: domain("sentry.io"), registration: "dynamic" },
  { id: "vercel", name: "Vercel", summary: "Projects, deployments, domains and runtime logs.", url: "https://mcp.vercel.com", category: "engineering", logo: domain("vercel.com"), registration: "dynamic" },
  { id: "supabase", name: "Supabase", summary: "Postgres databases, SQL, auth and storage.", url: "https://mcp.supabase.com/mcp", category: "engineering", logo: domain("supabase.com"), registration: "dynamic" },
  { id: "cloudflare", name: "Cloudflare", summary: "Workers, KV, R2, DNS and edge configuration.", url: "https://mcp.cloudflare.com/mcp", category: "engineering", logo: domain("cloudflare.com"), registration: "dynamic" },
  { id: "neon", name: "Neon", summary: "Serverless Postgres branches, schemas and queries.", url: "https://mcp.neon.tech/mcp", category: "engineering", logo: domain("neon.tech"), registration: "dynamic" },
  { id: "render", name: "Render", summary: "Services, deploys, logs and databases.", url: "https://mcp.render.com/mcp", category: "engineering", logo: domain("render.com"), registration: "client", setup: RENDER_SETUP },
  { id: "figma", name: "Figma", summary: "Files, components and design context.", url: "https://mcp.figma.com/mcp", category: "design", logo: domain("figma.com"), registration: "dynamic" },
  { id: "canva", name: "Canva", summary: "Designs, templates and exports.", url: "https://mcp.canva.com/mcp", category: "design", logo: domain("canva.com"), registration: "dynamic" },
  { id: "miro", name: "Miro", summary: "Boards, diagrams and sticky notes.", url: "https://mcp.miro.com", category: "design", logo: domain("miro.com"), registration: "dynamic" },
  { id: "webflow", name: "Webflow", summary: "Sites, pages and CMS collections.", url: "https://mcp.webflow.com/mcp", category: "design", logo: domain("webflow.com"), registration: "dynamic" }
];

export const CONNECTOR_GALLERY_CATEGORIES: readonly { id: ConnectorGalleryCategory; label: string }[] = [
  { id: "email", label: "Email" }, { id: "calendar", label: "Calendar" }, { id: "documents", label: "Documents" }, { id: "chat", label: "Chat" },
  { id: "projects", label: "Projects" }, { id: "crm", label: "CRM" }, { id: "support", label: "Support" }, { id: "finance", label: "Finance" },
  { id: "analytics", label: "Analytics" }, { id: "design", label: "Design" }, { id: "engineering", label: "Engineering" }
];

// MCP runtimes may report only the origin. Keep each Google product distinct even
// when the endpoint would otherwise collapse to the shared googleapis.com domain.
const workspaceLogos = new Map<string, Extract<McpServerLogo, { kind: "domain" }>>();
for (const entry of CONNECTOR_GALLERY) {
  if (entry.logo.kind !== "domain" || bundledFamilyFor(entry.url)?.id !== "google") continue;
  workspaceLogos.set(new URL(entry.url).hostname, entry.logo);
  workspaceLogos.set(entry.logo.domain, entry.logo);
}

export function googleWorkspaceLogo(host: string) {
  return workspaceLogos.get(host === "mail.google.com" ? "gmail.com" : host);
}

const normalise = (url: string) => url.replace(/\/+$/, "").toLowerCase();

/** Gallery entries the user has not added yet, matched by server URL so a renamed connector still counts. */
export function galleryEntriesNotAdded(addedUrls: readonly string[]): ConnectorGalleryEntry[] {
  const added = new Set(addedUrls.map(normalise));
  return CONNECTOR_GALLERY.filter((entry) => !added.has(normalise(entry.url)));
}

/** Whether the user must create their own OAuth app: the server does not register clients itself and Nora has none to supply. */
export function needsOwnClient(entry: ConnectorGalleryEntry, bundledFamilies: readonly string[]): boolean {
  return entry.registration === "client" && !hasBundledClient(entry.url, bundledFamilies);
}

/** Match the server identity independently of a connector's editable name. */
export function galleryEntryForUrl(url: string): ConnectorGalleryEntry | undefined {
  return CONNECTOR_GALLERY.find((entry) => normalise(entry.url) === normalise(url));
}

/**
 * A logo for a server before any connector to it exists here: the gallery's own when the server is listed, otherwise the
 * site's favicon, dropping an "mcp." host prefix since MCP endpoints rarely serve one themselves.
 */
export function connectorLogoForUrl(url: string): McpServerLogo | undefined {
  const listed = galleryEntryForUrl(url);
  if (listed) return listed.logo;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? domain(hostname.replace(/^mcp\./, "")) : undefined;
  } catch { return undefined; }
}
