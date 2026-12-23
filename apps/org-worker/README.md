# Nora org server (`org-worker`)

The org server owns organisations, members, roles, invites, the shared library, approvals, connector governance policies,
shared threads, AI usage records and the activity feed.
Nora Cloud (`https://teams.withnora.run`) and self-hosted servers run this same build; only configuration differs.
For a full self-hosting walkthrough, see [`docs/self-hosting-org-server.md`](../../docs/self-hosting-org-server.md).

Sign-in is always Nora's. The desktop exchanges its Nora session at `remote-api` (`POST /v1/server-tokens`) for a
short-lived token bound to one server's origin, and this server verifies it against Nora's public keys
(`https://remote-api.withnora.run/.well-known/jwks.json`). A server never sees Clerk tokens and needs no Clerk keys.
Members run shared items locally with their own connections. Review shared content for sensitive data and
protect stored webhook URLs. See [invite link handling](../../docs/self-hosting-org-server.md#protect-invite-links)
before enabling request logging.

## Layout

- `src/core/` — host-agnostic logic over a synchronous `SqlDatabase` port: members and invites, library, approvals,
  activity, per-user org index. Each operation runs in one transaction and returns its effects (live events, org-list
  updates, removed members).
- `src/handler.ts`, `src/router.ts`, `src/http/` — HTTP API, validated against the contracts in `shared/org-server/`.
- `src/cloudflare/` — adapters: one `OrgHub` Durable Object per org (SQLite, hibernatable WebSockets, approval-expiry
  alarm) and one `UserHub` per user (their org list).

## API (JSON under `/v1`, `Authorization: Bearer <server token>`, other websites refused)

| Method | Path | |
|---|---|---|
| GET | `/.well-known/nora-server` | Discovery (public). Lists the `web-admin` capability while the web admin is on, which is when the desktop links to it. |
| GET | `/join/:org/:code` | Public HTML join page an invite link opens: shows the org name for a valid code, then "Open in Nora" (`nora://join/…`), "Continue in browser" (web admin only) or download. No scripts, no referrer, never cached. |
| GET | `/approve/:org/:id` | Public HTML handoff page for approval deep links (`nora://approve/…`), or the web admin when it is on. Zero data leakage. |
| GET | `/thread/:org/:id` | Public HTML handoff page for shared-thread deep links (`nora://thread/…`). Zero data leakage. |
| GET | `/admin`, `/admin/*` | Web admin (`apps/org-web`), the only page allowed to call this API. Not found unless `CLERK_PUBLISHABLE_KEY` is set. |
| GET, POST | `/v1/orgs` | Your orgs; create one (you become owner) |
| GET, PATCH, DELETE | `/v1/orgs/:org` | Detail with members and your permissions; rename; delete (owner only) |
| PATCH, DELETE | `/v1/orgs/:org/members/:user` | Change role; remove (or leave, with your own ID) |
| GET, POST | `/v1/orgs/:org/invites` · DELETE `/invites/:id` | Invites; the code is returned once, only its hash is stored |
| POST | `/v1/orgs/:org/join` | Accept an invite `{ code }` |
| POST | `/v1/orgs/:org/join/preview` | What an invite `{ code }` is for, without accepting it |
| GET, POST | `/v1/orgs/:org/library` | List; publish (new item, or new version with `itemId`) |
| GET, DELETE | `/v1/orgs/:org/library/:item` | Item with versions; remove |
| GET | `/v1/orgs/:org/library/:item/versions/:n` | Version with its definition |
| POST | `/v1/orgs/:org/library/:item/installs` | Record that you installed a version |
| GET, POST | `/v1/orgs/:org/approvals` (`?scope=for-me\|mine`) | List; request approval from a user or role |
| GET | `/v1/orgs/:org/approvals/:id` · POST `/respond` · POST `/cancel` | First answer wins |
| GET, PATCH | `/v1/orgs/:org/policy` | Read or update connector governance policies and approval webhooks (`policy.manage` to edit) |
| GET, POST | `/v1/orgs/:org/threads` | List shared threads you participate in; create a shared thread |
| GET, DELETE | `/v1/orgs/:org/threads/:id` | Read thread + messages (participants only); stop sharing (owner only) |
| POST | `/v1/orgs/:org/threads/:id/messages` | Post human replies or mirrored turns (idempotent via `clientMsgId`) |
| POST, DELETE | `/v1/orgs/:org/threads/:id/participants` · `/:user` | Add or remove thread participants (or leave with your own ID) |
| POST | `/v1/orgs/:org/threads/:id/read` | Advance your read cursor (`lastReadSeq`) |
| GET | `/v1/orgs/:org/activity?before=&limit=` | Activity feed, newest first |
| POST | `/v1/orgs/:org/usage` | Upload your usage records `{ records }`; returns accepted, duplicate and rejected counts |
| GET | `/v1/orgs/:org/usage/summary?from=&to=` | Usage totals and breakdowns for inclusive UTC days; the whole org with `usage.view` (per-member rows only when the org policy's `usageMemberView` is `named`), otherwise only yours |
| GET (WebSocket) | `/v1/orgs/:org/events` | Live events; send `ping`, receive `pong` |

## Configuration

| Variable | Default | |
|---|---|---|
| `PUBLIC_ORIGIN` | — (required) | This server's origin. Tokens must name exactly this audience. |
| `SERVER_NAME` | `Nora` | Shown to members. |
| `TOKEN_ISSUER` | `https://remote-api.withnora.run` | |
| `JWKS_URL` | `https://remote-api.withnora.run/.well-known/jwks.json` | |
| `CLERK_PUBLISHABLE_KEY` | unset | Turns on the web admin. Works only on origins registered with Nora's Clerk instance and listed in `remote-api`'s `SERVER_SIGN_IN_ORIGINS`, so self-hosted servers leave it unset for now. |
| `DIRECTORY` | unbound | Nora Cloud only: a D1 database (`directory/migrations`) listing its organisations for Citosoft: name, owners' contact details, member, library and AI usage counts, last use. Without it, as on every self-hosted server, nothing is reported. Organisations are listed when created or used; `node directory/catchUp.mjs <dev\|cloud>` adds older ones once, marked as having no recorded use. |
| `BILLING` | unbound | Nora Cloud only: a service binding to Nora's private billing service. Without it, as on every self-hosted server, nothing is charged and the billing page and routes do not exist. |
| `RATE_LIMITER` | unbound | Optional Workers rate-limit binding (Nora Cloud sets one). |

## Development

```sh
npm install && npm --prefix ../org-web install
npm run typecheck && npm test   # core and HTTP tests run on Node's built-in SQLite
npm run dev                     # wrangler dev (workerd) on http://localhost:8787
npm run deploy                  # Nora Cloud only: wrangler deploy --env cloud
npm run deploy:dev              # Hosted dev environment: wrangler deploy --env dev (teams-dev.withnora.run)
```

`dev` and both deploy scripts build the web admin first. To sign in to it locally, use the hosted development services:

```sh
npm run dev -- --var CLERK_PUBLISHABLE_KEY:<the pk_test_ key in env.dev> \
  --var TOKEN_ISSUER:https://remote-api-dev.withnora.run \
  --var JWKS_URL:https://remote-api-dev.withnora.run/.well-known/jwks.json
```

Run `npm --prefix ../org-web run watch` alongside it to rebuild the site as you edit.

`wrangler dev` runs Cloudflare's open-source `workerd` runtime, so it also exercises the self-hosting path. To test
signed-in calls locally, point `JWKS_URL` at a server publishing a test key (`--var JWKS_URL:http://…`) and sign
tokens with that key for `aud: http://localhost:8787`.

Self-hosting off Cloudflare (a `workerd` Docker image with Durable Object storage on a volume) is planned; keep
platform APIs inside `src/cloudflare/` so the core stays portable.
