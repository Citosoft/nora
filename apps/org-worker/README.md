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

## API (JSON under `/v1`, `Authorization: Bearer <server token>`, browsers refused)

| Method | Path | |
|---|---|---|
| GET | `/.well-known/nora-server` | Discovery (public) |
| GET | `/join/:org/:code` | Public HTML join page an invite link opens: shows the org name for a valid code, then "Open in Nora" (`nora://join/…`) or download. No scripts, no referrer, never cached. |
| GET | `/approve/:org/:id` | Public HTML handoff page for approval deep links (`nora://approve/…`). Zero data leakage. |
| GET | `/thread/:org/:id` | Public HTML handoff page for shared-thread deep links (`nora://thread/…`). Zero data leakage. |
| GET, POST | `/v1/orgs` | Your orgs; create one (you become owner) |
| GET, PATCH, DELETE | `/v1/orgs/:org` | Detail with members and your permissions; rename; delete (owner only) |
| PATCH, DELETE | `/v1/orgs/:org/members/:user` | Change role; remove (or leave, with your own ID) |
| GET, POST | `/v1/orgs/:org/invites` · DELETE `/invites/:id` | Invites; the code is returned once, only its hash is stored |
| POST | `/v1/orgs/:org/join` | Accept an invite `{ code }` |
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
| `RATE_LIMITER` | unbound | Optional Workers rate-limit binding (Nora Cloud sets one). |

## Development

```sh
npm install
npm run typecheck && npm test   # core and HTTP tests run on Node's built-in SQLite
npm run dev                     # wrangler dev (workerd) on http://localhost:8787
npm run deploy                  # Nora Cloud only: wrangler deploy --env cloud
npm run deploy:dev              # Hosted dev environment: wrangler deploy --env dev (teams-dev.withnora.run)
```

`wrangler dev` runs Cloudflare's open-source `workerd` runtime, so it also exercises the self-hosting path. To test
signed-in calls locally, point `JWKS_URL` at a server publishing a test key (`--var JWKS_URL:http://…`) and sign
tokens with that key for `aud: http://localhost:8787`.

Self-hosting off Cloudflare (a `workerd` Docker image with Durable Object storage on a volume) is planned; keep
platform APIs inside `src/cloudflare/` so the core stays portable.
