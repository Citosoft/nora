# Nora remote control-plane Worker

The Worker provisions a Cloudflare Tunnel for each desktop installation and keeps a runtime directory in Clerk
private metadata. Conversation traffic goes through the tunnel to the desktop. The Worker also issues
[server tokens](#server-tokens) and handles [push notifications](#push-notifications), including device tokens
and notification content.

> [!WARNING]
> Before provisioning, verify TLS coverage for the runtime hostnames and apply the [runtime edge rules](#runtime-edge-rules).
> A wildcard for `*.example.com` covers `<label>.example.com` but does not cover `<label>.remote.example.com`.
> Changing the hostname suffix changes every runtime address. Plan for reprovisioning and DNS cleanup.

## API

The runtime and push routes below require
`Authorization: Bearer <Clerk session JWT>`; the user ID comes only from the verified `sub` claim. `:id` is the
installation ID.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/v1/runtimes/provision` | Create or repair the caller's tunnel, ingress, DNS and directory entry; returns `{ runtime, connectorToken }` |
| `GET` | `/v1/runtimes` | `{ runtimes }` for the caller |
| `PATCH` | `/v1/runtimes/:id` | Rename (`{ name }`) |
| `DELETE` | `/v1/runtimes/:id` | Drop connections, delete tunnel + DNS record, remove the entry |
| `POST` | `/v1/runtimes/:id/rotate` | New tunnel secret, drop connections, return a new `connectorToken` |
| `POST` | `/v1/push/devices` | Phone registers or refreshes its Expo push token (`{ deviceId, token, platform }`); returns `{ device }` without the token |
| `DELETE` | `/v1/push/devices/:deviceId` | Phone stops receiving notifications; 404 if the device is not registered |
| `POST` | `/v1/push/send` | Desktop sends `{ installationId, notifications }` to every phone on the account; returns `{ delivered }` |

Push bodies are validated against `shared/remote-access/push.ts`.

Errors use `{ error: { code, message } }`: `invalid` 400 (405 for a wrong method, with `Allow`), `unauthenticated`
401, `forbidden` 403 (disallowed browser `Origin`), `not-found` 404 (including another account's runtime ID),
`quota`/`conflict` 409, `rate-limited` 429, `upstream` 502 (Clerk/Cloudflare failure), `internal` 500 (including
misconfiguration). Messages are generic; upstream details are never returned or logged.

## Develop and test

Requires Node 20+ (tested with Node 24). Install inside this package only; nothing here depends on the repository
root's `node_modules`.

```sh
cd apps/remote-worker
npm install
npm run typecheck      # tsc --noEmit
npm test               # vitest run (fakes only, no network)
npm run dev            # wrangler dev (local workerd)
```

The shared contract lives in `../../shared`. It is wired three ways, all pinned to this package's own `zod`:
`tsconfig.json` `paths` (typecheck, and esbuild honours it for `@shared/*`), `wrangler.jsonc` `alias` (bundle) and
`vitest.config.ts` `resolve.alias` (tests). `test/moduleResolution.test.ts` fails if the shared files ever bind to a
different zod copy.

For `wrangler dev`, put local secrets in `apps/remote-worker/.dev.vars` (git-ignored), for example:

```
CLERK_SECRET_KEY=<development secret key>
CLERK_PUBLISHABLE_KEY=<development publishable key>
CLOUDFLARE_API_TOKEN=<scoped development token>
CLOUDFLARE_ACCOUNT_ID=<32 hex>
CLOUDFLARE_ZONE_ID=<32 hex>
RUNTIME_HOSTNAME_SUFFIX=<test zone hostname>
HOSTNAME_SECRET=<at least 32 random characters>
EXPO_ACCESS_TOKEN=<Expo access token; optional, needed only to send pushes>
ALLOWED_ORIGINS=http://localhost:8081
```

`wrangler dev` with real credentials creates real tunnels and DNS records. Use a separate test zone/account.

## Configuration

The checked-in Wrangler configuration targets Nora infrastructure. For your own deployment, replace the account,
zone, routes, runtime suffix, origins and Clerk configuration before running any provisioning or deployment commands.
Keep development and production in separate accounts or zones with separate Clerk instances.

### Runtime edge rules

Each tunnel serves responses from a user-controlled computer. When runtime hosts share a parent domain with
the web app or sign-in service, restrict them to API traffic. Verify both zone rules before enabling provisioning.

- **WAF custom rule** `nora_runtime_block_rendering` blocks browser requests whose `Sec-Fetch-Dest` asks to display or
  execute content (`document`, frames, workers, scripts, …). The app only uses `fetch` and WebSocket; native clients
  send no Fetch Metadata and are unaffected.
- **Response header rule** `nora_runtime_sandbox_headers` removes `Set-Cookie` and sends
  `Content-Security-Policy: sandbox; default-src 'none'; frame-ancestors 'none'` plus `X-Content-Type-Options: nosniff`,
  covering browsers without Fetch Metadata.

Review the rules against your own zone first. From `apps/remote-worker`, run
`node scripts/apply-runtime-edge-rules.mjs --dry-run` to print the proposed rules. The script reads the top-level
zone and suffix from `wrangler.jsonc`. Running it without `--dry-run` applies the rules. Use a separate short-lived
token scoped to that zone with **Zone WAF Edit** and **Transform Rules Edit**. Verify the deployed rules after
any hostname or zone change.

### Worker settings

Secrets (`wrangler secret put <NAME>`):

| Name | Notes |
|---|---|
| `CLERK_SECRET_KEY` | Clerk Backend API key (`sk_live_…`). Used for JWKS lookup and private-metadata reads/writes. |
| `EXPO_ACCESS_TOKEN` | Required only for sending push notifications. |
| `CLOUDFLARE_API_TOKEN` | Scoped API token, permissions below. |
| `SERVER_TOKEN_SIGNING_KEY` | Optional. Private ES256 JWK as JSON (see [Server tokens](#server-tokens)). Unset disables `/v1/server-tokens` and the JWKS only. |
| `HOSTNAME_SECRET` | ≥ 32 random characters (`openssl rand -base64 48`). HMAC key for hostname labels. **Changing it changes every runtime hostname**; treat it as permanent. |

Set these values in the `vars` section of your Wrangler configuration.

| Name | Example | Notes |
|---|---|---|
| `CLERK_PUBLISHABLE_KEY` | — | Determines the expected token issuer. |
| `CLOUDFLARE_ACCOUNT_ID` | — | Your account ID. |
| `CLOUDFLARE_ZONE_ID` | — | The zone that serves the runtime hostnames. |
| `RUNTIME_HOSTNAME_SUFFIX` | `example.com` | Verify TLS coverage before provisioning. |
| `MAX_RUNTIMES_PER_USER` | `3` | Allowed range 1–10. |
| `ALLOWED_ORIGINS` | `https://app.example.com` | Comma-separated exact origins for CORS and authorized parties. |
| `SERVER_SIGN_IN_ORIGINS` | empty | Comma-separated exact origins of org web admin pages. They may only request a server token for themselves. |

### Cloudflare API token

Grant the Worker **Cloudflare Tunnel Edit** for the target account and **DNS Edit** for the runtime zone only.
Keep edge rule permissions on a separate token. Store credentials in Worker secrets and plan for rotation.

### Clerk

Use the secret and publishable keys from the same instance as the desktop and mobile clients for that environment.
The Worker verifies the session signature, issuer and lifetime. It checks the authorized party against the configured
origins when the claim is present. Keep local development origins out of production.

- Directory data is stored at `privateMetadata.noraRuntimes[installationId]` with Clerk's merge-patch
  `updateUserMetadata` (deep merge; `null` deletes a key), so concurrent writes to different installations do not
  overwrite each other. Clerk is not transactional; quota is enforced by re-reading after a new entry is written and
  rolling back the caller's own entry if it landed over the limit.

### Push notifications

With push enabled, the desktop sends notification titles, bodies and navigation data to the Worker. The Worker
forwards them to Expo for delivery to the account's registered phones. Approval text and thread summaries can
be sensitive. Keep payloads and device tokens out of diagnostics. The Worker:

- refuses any request carrying an `Origin` header (`forbidden`), so browsers, including the web app, cannot send;
- requires `installationId` to be one of the caller's own runtimes (`not-found` otherwise);
- sends one Expo message per phone per notification (`sound: "default"`, `priority: "high"`, `channelId: "default"`,
  `data` matching `pushPayloadDataSchema`) to `https://exp.host/--/api/v2/push/send`, at most 100 per request,
  authenticated with the `EXPO_ACCESS_TOKEN` secret;
- removes phones whose ticket comes back `DeviceNotRegistered`.

Phones are kept in Clerk private metadata under `noraPushDevices` (`{ [deviceId]: { deviceId, platform,
registeredAt, token } }`), next to `noraRuntimes`, at most `PUSH_LIMITS.maxDevicesPerUser` (10) per account
(`quota` beyond that). Registering a token that another device ID holds moves it to the new device, so an app
reinstall does not leave a duplicate. Push tokens are never returned or logged, and Expo's error payloads (which can
echo tokens) are dropped. Only Expo push tickets are checked; delivery receipts are not polled.

### Server tokens

`POST /v1/server-tokens { audience }` exchanges the caller's Clerk session for a short-lived (6 hour) ES256 token
that proves their Nora account to one org server (`apps/org-worker`, Nora Cloud or self-hosted). The token's `aud` is
the server's exact origin (https, or loopback http for development), so a server cannot replay it elsewhere. Claims:
`sub` (Clerk user ID), `email` (only when verified), `emailVerified`, `name`. Audiences are not logged, so Nora does not build a list of self-hosted servers.

Browsers are refused except on `SERVER_SIGN_IN_ORIGINS`, the org web admin pages. Such a page gets a 10 minute token
for its own origin only, and neither it nor a Clerk session created on it (`azp`) can use any other route. An origin
cannot be in both this list and `ALLOWED_ORIGINS`; the Worker refuses to start with that configuration.

Org servers verify tokens with the public keys at `GET /.well-known/jwks.json` (unauthenticated, cached 5 minutes).
Create the key once and keep it: rotating it signs everyone out of org servers until their desktops fetch new tokens.

```sh
node -e 'crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign"]).then(k=>crypto.subtle.exportKey("jwk",k.privateKey)).then(j=>console.log(JSON.stringify({kty:j.kty,crv:j.crv,x:j.x,y:j.y,d:j.d,kid:"nora-1"})))' \
  | npx wrangler secret put SERVER_TOKEN_SIGNING_KEY
```

### Rate limiting

The [rate limit bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) in
`wrangler.jsonc` cover authenticated requests, provisioning and rotation, and push operations. Use distinct
namespace IDs within your account. Counters are per location and eventually consistent.

## Deploy

1. Check the target account, domain, TLS coverage and edge rules. Review each environment in `wrangler.jsonc`.
2. Set the [Worker secrets](#worker-settings) for the intended environment using `npx wrangler secret put <NAME>`.
3. Check the bundle locally with `npx wrangler deploy --dry-run --outdir dist/dry-run`.
4. From this package, run `npm run deploy` only after confirming the deployment target.

## Operations

- **Cleanup.** Scheduled cleanup preserves connected computers and rechecks inactive installations before removal.
  A returning desktop may need to provision its tunnel again. Investigate cleanup failures before removing resources.
- **Rotation.** Restart the desktop connector with the new token after rotation. If the tunnel no longer exists,
  provision a replacement.
- **Logging.** Review Worker, proxy and tunnel logging separately. Exclude authorization headers, ticket URLs,
  connector tokens, notification contents and device tokens from logs and support bundles.
