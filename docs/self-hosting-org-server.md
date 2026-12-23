# Self-Hosting the Nora Org Server

Nora Cloud (`https://teams.withnora.run`) and self-hosted organisation servers run the exact same open-source Worker in [`apps/org-worker`](../apps/org-worker/). Hosting the Worker in your Cloudflare account gives you control over the organisation database. Members still authenticate through Nora, and optional notifications can send information to other services.

## What the server stores (and what stays local)

The Worker stores the following in Cloudflare Durable Objects backed by SQLite.

- Memberships, roles, invite hashes and activity records.
- Published bot, workflow and app definitions. Review instructions, prompts and configuration before publishing. Credential detection can miss secrets in free text.
- Approval requests, document contents, links, edits and decisions. Approval titles also appear in organisation activity.
- Connector policies and optional webhook URLs. Treat webhook URLs as secrets and restrict access to storage and backups.
- Shared thread messages. When the owner mentions another organisation member in a shared thread, that member can gain access to the discussion.
- AI usage summaries such as models, tools, token counts and costs. The usage records exclude prompts, replies and file contents.

Members run installed items locally with their own provider and connector accounts. The server does not automatically copy workspace files, private conversations or local credentials. **Anything included in a shared message, published definition or review document goes to the server.** Check the contents and recipients before sharing.

If you enable approval webhooks, the configured destination receives the organisation name, approval title, requester identity (which can be an email address) and review link. Use a restricted channel and keep sensitive details out of titles. The webhook omits the review documents.

The self-hosted configuration below leaves the Nora Cloud directory and billing integrations disabled. On Nora Cloud, Citosoft records organisation names, owner names and email addresses, member and library counts, AI usage counts and last activity in its directory.

## How authentication works

The org Worker verifies signatures using public keys. You do not need to configure a Clerk secret or a signing key on it.

1. Every member signs in to Nora Desktop with their normal Nora account.
2. When connecting to your server (for example `https://nora.yourcompany.com`), Nora Desktop exchanges its session at `https://remote-api.withnora.run/v1/server-tokens` for a short-lived ES256 JWT whose `aud` claim is bound strictly to `https://nora.yourcompany.com`.
3. Your org server verifies the token signature against Nora's public keys at `https://remote-api.withnora.run/.well-known/jwks.json` and rejects any token whose `aud` does not match its `PUBLIC_ORIGIN`.

Because tokens are audience-bound, a token issued for one server cannot be replayed against Nora Cloud or any other self-hosted server.

## Prerequisites

- A [Cloudflare](https://dash.cloudflare.com/) account with a domain managed by Cloudflare DNS (for a custom domain route)
- Node.js 24+ and npm
- `wrangler` (installed automatically via `npm install` in `apps/org-worker`)

> **Cloudflare plan note:** SQLite-backed Durable Objects work on the Workers Free plan for small teams (roughly 5–15 small orgs within the 100,000 requests/day account cap). For production team use, enable **Workers Paid** ($5/month) so hitting the free daily limit never interrupts your team.

## Step 1: Clone and install

```sh
git clone https://github.com/Citosoft/nora.git
cd nora/apps/org-worker
npm install
npm --prefix ../org-web install  # npm run dev builds the web admin before starting Wrangler
```

Run the built-in tests to verify your environment:

```sh
npm run typecheck && npm test
```

## Step 2: Create your Wrangler config

[`apps/org-worker/wrangler.jsonc`](../apps/org-worker/wrangler.jsonc) is neutral at the top level and includes Nora Cloud's `cloud` and `dev` environments. Create a separate `wrangler.selfhost.jsonc` (do not commit company-specific hostnames if you fork publicly):

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "nora-org-server",
  "main": "src/index.ts",
  "compatibility_date": "2026-11-01",
  "workers_dev": false,
  "preview_urls": false,

  "alias": {
    "zod": "./node_modules/zod/index.js"
  },

  "routes": [
    { "pattern": "nora.yourcompany.com", "custom_domain": true }
  ],

  "vars": {
    "PUBLIC_ORIGIN": "https://nora.yourcompany.com",
    "SERVER_NAME": "Acme Nora"
  },

  "durable_objects": {
    "bindings": [
      { "name": "ORG_HUB", "class_name": "OrgHub" },
      { "name": "USER_HUB", "class_name": "UserHub" }
    ]
  },

  "migrations": [
    { "tag": "v1", "new_sqlite_classes": ["OrgHub", "UserHub"] }
  ],

  "observability": { "enabled": true, "logs": { "enabled": true, "invocation_logs": false } },

  // Optional: per-user rate limiting (requires Workers Paid or eligible plan)
  "ratelimits": [
    { "name": "RATE_LIMITER", "namespace_id": "4201", "simple": { "limit": 120, "period": 60 } }
  ]
}
```

### Protect invite links

Invite links contain a code that grants access subject to the invite restrictions. The database stores a hash, but the full link can appear in request logs. The example disables [Worker invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#invocation-logs). Check any proxy, analytics and log export settings separately. Use a synthetic invite to verify redaction before inviting members.

Share invitations privately. Prefer an email restriction and a short expiry. Revoke exposed invitations and check the member list for unexpected joins.

### Configuration reference

| Variable / Binding | Required | Default | Description |
|---|---|---|---|
| `PUBLIC_ORIGIN` | **Yes** | — | Exact HTTPS origin members connect to (e.g. `https://nora.yourcompany.com`, no trailing slash). Must match the route hostname; tokens are rejected if `aud` differs. |
| `SERVER_NAME` | No | `Nora` | Friendly server label shown in Nora Desktop Settings. |
| `TOKEN_ISSUER` | No | `https://remote-api.withnora.run` | Expected JWT `iss` claim. Leave default unless running a custom token issuer. |
| `JWKS_URL` | No | `https://remote-api.withnora.run/.well-known/jwks.json` | Public JWKS endpoint used to verify Nora server tokens. |
| `RATE_LIMITER` | No | unbound | Optional Cloudflare Workers rate-limit binding keyed by verified Nora user ID. |

## Step 3: Deploy to Cloudflare

Authenticate Wrangler with your Cloudflare account and deploy:

```sh
npx wrangler login
npx wrangler deploy --config wrangler.selfhost.jsonc
```

Cloudflare automatically provisions the TLS certificate and DNS record for `custom_domain: true`, creates the `OrgHub` and `UserHub` SQLite Durable Object classes, and starts serving requests.

## Step 4: Verify the deployment

Check the public discovery endpoint:

```sh
curl -sS https://nora.yourcompany.com/.well-known/nora-server
```

Expected response:

```json
{
  "name": "Acme Nora",
  "origin": "https://nora.yourcompany.com",
  "protocolVersion": 1
}
```

Verify that unauthenticated API calls are rejected cleanly with `401`:

```sh
curl -i https://nora.yourcompany.com/v1/orgs
```

## Step 5: Connect Nora Desktop

1. Open **Nora Desktop** and sign in with your Nora account.
2. Go to **Settings → Organisations**.
3. Click **Create organisation** (or open **Servers** to add a server first), choose a custom server, and enter `https://nora.yourcompany.com`.
4. Create your organisation — you become its `Owner`.
5. Generate an invite link from **Members** and share it with teammates. Invite links (`https://nora.yourcompany.com/join/<orgId>/<code>`) open a zero-script handoff page that launches Nora Desktop via `nora://join/…` and automatically registers your self-hosted server for them.

## Local development & testing

You can run the org server locally on Cloudflare's open-source `workerd` runtime:

```sh
cd apps/org-worker
npm run dev
```

This starts the worker at `http://localhost:8787` using the top-level settings in `wrangler.jsonc`. To test authenticated requests locally without hitting production JWKS, pass `--var JWKS_URL:http://…` pointing to a local test key server and sign tokens for `aud: http://localhost:8787`.

## Upgrading

Pull the latest version of `nora`, install dependencies in `apps/org-worker`, and re-deploy with your config:

```sh
git pull
cd apps/org-worker
npm install
npx wrangler deploy --config wrangler.selfhost.jsonc
```

SQLite schema migrations inside `OrgHub` and `UserHub` run automatically and idempotently on first access after a deploy. Keep the `migrations` block in your Wrangler config append-only (do not remove `v1`).

## Current limitations & roadmap

- **Phone push notifications:** Push notifications for approvals and shared-thread mentions currently relay through Nora Desktop while the member's desktop app is online. Direct server-to-phone push from self-hosted servers is not yet supported.
- **Non-Cloudflare hosting:** All domain logic lives in `apps/org-worker/src/core/` behind a synchronous SQLite port (`src/cloudflare/` holds the Cloudflare adapters), keeping the codebase ready for a standalone `workerd`/Docker container in a future release.
