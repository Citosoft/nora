# Nora mobile and web app (`apps/mobile`)

The Nora client for phones and browsers: sign in with the same Clerk account as Nora Desktop, see your linked computers
("runtimes"), chat with agents, follow streamed progress, approve actions and stop tasks. It is one Expo Router codebase
that ships first as a static web app / installable PWA at `https://app.withnora.run`, with iOS and Android builds from the
same code later. Product spec: `docs/v3/Nora_v3_mobile_remote_spec_v1_1.md`.

The control-plane Worker lists linked computers and manages push registration. Conversation requests and realtime
events travel through each computer's Cloudflare Tunnel to the desktop. The desktop checks the account session
and issues short-lived, single-use tickets for realtime connections. Redact ticket URLs from logs and support reports.

## Requirements

- Node 24 and npm 11.
- Only this folder needs `npm install`. The shared contracts in the repository's `shared/` folder are compiled in from
  source (see "Shared contracts").

## Configuration

Copy `.env.example` to `.env` (git-ignored):

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Publishable key of the **same Clerk instance as Nora Desktop**. If unset, the app shows a "Nora isn't set up yet" screen instead of crashing, and `expo export` still succeeds. |
| `EXPO_PUBLIC_REMOTE_API_URL` | Control-plane Worker base URL. Defaults to `https://remote-api.withnora.run`. |

`EXPO_PUBLIC_*` values are inlined at build time; rebuild after changing them.

### Clerk setup

1. Use the Clerk application Nora Desktop already signs in with (runtimes only accept tokens from their owner's account).
2. Allow the exact web app origin in the matching Clerk instance. Use a separate development instance for
   local origins such as `http://localhost:8081`. Enable the sign-in methods you want on the web.
3. For native builds, enable the Native API and register the iOS bundle ID (`com.citosoft.nora`) and Android package
   (`run.withnora.app`) so the hosted
   sign-in (Account Portal) can redirect back; the `@clerk/expo` config plugin registers the callback scheme. In Clerk's
   mobile SSO redirect allowlist, add `com.citosoft.nora://callback` for iOS. Update both the native app registration and
   this allowlist whenever the bundle ID changes; hosted iOS authentication derives its callback from the bundle ID.
4. On the web the app loads Clerk's browser SDK from the instance's Frontend API domain; content blockers that block it
   show a "Can't reach the sign-in service" message after 15 seconds.

## Development

### Offline demo

Choose **Explore demo** from the welcome, sign-in loading, or missing-configuration screen. It opens the normal app
with a simulated computer, chats, bots, approval and question requests, and editable settings. Demo preferences and
pending commands use a separate in-memory store; no Clerk session, runtime HTTP request or WebSocket is used.
**Leave demo** resets all sample data and returns to the real sign-in flow. TestFlight reviewer instructions are in
`store/app-store-listing.md`.

```sh
npm install
npx expo start --web        # web on http://localhost:8081
npx expo start              # Expo dev server for a development build on iOS/Android
npm run typecheck           # tsc --noEmit (app, tests and the shared contracts it imports)
npm test                    # vitest: non-UI logic only
```

## Web export and deploy

For your own deployment, set the account and custom domain in `wrangler.jsonc` before running `npm run deploy:web`.
Only use a Clerk **publishable** key in this package. Check the [runtime edge rules](../remote-worker/README.md#runtime-edge-rules)
before linking computers. To export without publishing, run the following command.

```sh
npm run export:web          # expo export --platform web, then stamps dist/sw.js
```

`dist/` is a static single-page app (`web.output: "single"`): every route is served by `index.html`. Deploy it to any
static host, for example Cloudflare Pages (`dist` as the output directory; `public/_headers` is copied into `dist/`):

- **SPA fallback**: unknown paths must serve `/index.html` (Cloudflare Pages does this automatically when there is no
  `404.html`; elsewhere add a rewrite).
- **Service worker**: serve `/sw.js` (and `/index.html`) with `Cache-Control: no-cache` so new deploys are picked up;
  hashed files under `/_expo/static/` can be cached forever.
- HTTPS is required (service worker, Web Crypto IDs, Clerk).

Why `single` and not `static` output: every signed-in route depends on runtime IDs and data that only exist after sign-in
in the browser, so there is nothing useful to pre-render, and Clerk's browser SDK is client-only. A single SPA shell keeps
the build independent of Clerk configuration and avoids rendering Clerk on the server.

### PWA pieces

- `public/manifest.webmanifest` and `public/icons/*` (generated from `assets/icon-ios.png`, the App Store icon, with macOS `sips`), linked from
  `public/index.html` (the HTML template Expo uses for single-page output).
- `public/sw.js`: caches only the versioned app shell (HTML entry, manifest, icons, hashed JS/CSS). Navigation is network
  first with the cached shell as an offline fallback; it never touches cross-origin requests, so runtime, Worker and Clerk
  traffic is never cached. `scripts/stampServiceWorker.mjs` writes a content hash build ID and the shell list after
  export; on activation older `nora-shell-*` caches are deleted and the new worker takes over immediately.
  It is registered only on web in production builds.
- Settings → "Add to Home Screen" (a page in `src/state/helpPages.ts`, with the privacy and setup pages) and a dismissible hint on the new-chat screen explain installation per browser.

## Native (iOS/Android)

`app.json` carries the native config (iOS bundle ID `com.citosoft.nora`, Android package `run.withnora.app`, scheme `nora`, splash, icons). Generate
native projects with `npx expo prebuild` (continuous native generation; `ios/` and `android/` are git-ignored) and build
with `npx expo run:ios|android` or EAS (`npx eas-cli build`). Native-specific pieces live behind platform files:

| Adapter | Native (`*.ts`) | Web (`*.web.ts`) |
|---|---|---|
| `platform/clerkTokenCache` | Clerk's SecureStore token cache | Clerk's own web session |
| `platform/keyValueStorage` | AsyncStorage | `localStorage` (failures ignored) |
| `platform/randomId` | `expo-crypto` UUID | Web Crypto UUID |
| `platform/openExternalUrl` | in-app browser (`expo-web-browser`) | new tab, `noopener` |
| `platform/foregroundSignals` | `AppState` → active | `visibilitychange` + `online` |
| `platform/serviceWorker`, `installContext`, `reloadApp` | no-ops | PWA behaviour |
| `platform/pushNotifications` | `expo-notifications` (permission, Expo token, Android `default` channel, foreground banners, taps) | no-op (`platform: null`) |
| `components/auth/SignInPanel` | Clerk hosted sign-in (`useHostedAuth`) | Clerk `<SignIn routing="hash">` |

### Device storage

Clerk manages sign-in tokens through SecureStore on native devices and the browser session on web. Nora stores
preferences, computer names and addresses, drafts and pending commands in AsyncStorage on native devices or
`localStorage` on web. These stores provide no application-level encryption. Unsent messages can contain sensitive
work material. Signing out through Settings clears drafts and pending commands.

On native devices, push registration also stores a device ID and, while registered, the user ID and Expo push token.
The device ID survives sign-out. Keep storage dumps out of bug reports.

### Push notifications

Native iOS and Android builds can notify the user when a thread finishes or something needs them (an approval, a
question, a connector sign-in, a paused workflow). The phone never hears from its computers directly about this: the
desktop asks the control-plane Worker to push, and the Worker sends through Expo's push service to every phone
registered on the account (see `apps/remote-worker/README.md`, contract in `shared/remote-access/push.ts`).

Notification titles and bodies can include thread names, completion summaries and approval text. These pass
through the Worker and Expo and may appear on a lock screen. Leave push off for sensitive work or hide previews
in the device's notification settings.

- **Opt-in.** Settings → Notifications (`pushNotificationsEnabled`, off by default). Turning it on asks for the OS
  permission and registers only if it is granted; when it was refused, Settings explains and offers **Open Settings**
  (`Linking.openSettings`).
- **One-time offer.** Once a computer is linked, the new-chat screen shows a card ("Get notified when a thread finishes or
  needs you") with **Turn on** (same as the Settings switch) and **Not now**. Either answer sets `pushPromptDismissed`
  and the card never returns; it is skipped when notifications are already on, refused at the OS level or unsupported.
- **Registration** (`push/pushRegistration.ts`): `POST /v1/push/devices` with a random device ID kept in
  `nora.pushDevice.v1` (separate from preferences, so it survives sign-out), the Expo token (EAS `projectId` from
  `expo-constants`) and the platform. It runs after sign-in, when the token rotates and when the app returns to the
  foreground, only while the setting is on and permission is granted. Turning the setting off or signing out sends
  `DELETE /v1/push/devices/:deviceId`. Demo mode, the web app and simulators never register. Android builds show the
  setting only once `app.json` sets `android.googleServicesFile` (Firebase is not set up yet, so today push is iOS-only).
- **Taps** (`push/pushTaps.ts`, `hooks/usePushNotificationTaps.ts`): the message `data` is parsed with
  `pushPayloadDataSchema`; a thread target opens that conversation on that computer, anything else opens the
  computer's inbox. A tap that launched the app waits until sign-in completes and wins over "Open at launch".
- **Native setup.** `app.json` carries the `expo-notifications` plugin, so a new native build is required (OTA updates
  cannot add it). iOS needs an APNs key in EAS credentials (`eas credentials -p ios`); Android needs FCM V1 credentials in
  EAS and a `google-services.json` for `run.withnora.app` referenced from `android.googleServicesFile`.

### Over-the-air updates

EAS Update delivers compatible JavaScript, styling and bundled asset changes to native release builds. The
`production` build profile (including TestFlight) receives the `production` channel; internal preview builds receive
`preview`. Build a new binary once after enabling `expo-updates`; earlier TestFlight builds cannot receive updates.

From `apps/mobile`, publish an iOS update to the intended channel with its matching EAS environment:

```sh
npx eas-cli@latest update --platform ios --channel preview --environment preview --message "Describe the change"
# After validation and explicit approval to deploy to production:
npx eas-cli@latest update --platform ios --channel production --environment production --message "Describe the change"
```

EAS injects the selected environment's public configuration during export. Native fingerprinting determines the OTA
runtime, so native dependency, SDK or native configuration changes get a separate compatibility boundary automatically.
Ship a new binary for those changes; the public `expo.version` can stay the same while EAS increments its build number.
JavaScript-only updates target the matching installed fingerprint. Older builds that used the app-version runtime
remain isolated from fingerprinted updates.

Release builds check for updates at startup and when returning to the app. When an update is available, a full-screen
prompt offers to download and restart; updates already downloaded by Expo offer “Restart and update”. Failed installs
can be retried, and “Not now” keeps the current app available. Offline checks never block startup. This prompt itself
must first reach older installations through the existing background-download / next-restart flow (up to two cold
launches). Web/PWA deployments continue to use the separate web export and deploy flow above.

## Shared contracts

The app imports the repository's `shared/` contracts directly (`@shared/remote-access/*`, `@shared/conversations/*`,
`@shared/types/*`), including the desktop's own conversation reducer (`applyConversationEvent`). Resolution is configured
in three places that must stay in step:

- `tsconfig.json` `paths`: `@shared/*` → `../../shared/*`, `zod` → this package's `node_modules/zod`.
- `metro.config.js`: watches `../../shared`, resolves `@shared/*` and `@/*`, and resolves every bare import made from a
  shared file (only `zod` today) as if imported from this package, so the bundle uses `apps/mobile/node_modules/zod`.
- `vitest.config.mts`: the same aliases for tests.

## Code layout

```
src/app/            Expo Router routes (thin: read params, render a screen)
src/components/     UI by surface: screens/, chat/, approvals/, conversations/, runtimes/, settings/, tasks/, auth/,
                    shell/, markdown/, common/ (primitives)
src/api/            HTTP: requestJson (timeouts, bearer, zod), directory client (Worker), runtime client (/v1)
src/commands/       Pending-command store and executor (idempotent retries with saved IDs)
src/realtime/       Realtime connection (tickets, subscribe, auth refresh, backoff, catch-up, dedupe)
src/session/        Per-runtime session (capability handshake + realtime fan-out), registry, service composition
src/state/          Pure helpers: view wiring, execution state, chat list sections, compatibility, chat and question state
src/reachability/   Direct anonymous probe of a runtime
src/preferences/    Device preferences (zod-validated)
src/platform/       Platform adapters (*.ts native, *.web.ts web)
src/context/, src/hooks/, src/theme/, src/types/, src/markdown/, src/navigation/, src/config/
tests/unit/         vitest tests for the non-UI logic
```

## Behaviour notes

- **Reachability** is decided by calling the computer itself (`GET /v1/runtime/info` with a fresh session token, 5 s timeout);
  being listed by the Worker never counts as online. "Last connected" is what this device observed, stored locally.
- **Realtime**: ticket → `wss://…/v1/realtime?ticket=` → `subscribe {after}`; socket auth is refreshed with a new ticket
  before `authExpiresAt`; a 25 s ping with a 60 s silence timeout detects dead sockets; reconnects use capped exponential
  backoff with jitter (1 s → 30 s) and resume from the last applied cursor; `resync`, or a `ready` cursor ahead of ours,
  triggers HTTP catch-up over `GET /v1/events` pages; events at or below the last cursor are dropped. Close `4401` gets a
  new ticket immediately; `4403` stops and shows an error. Returning to the foreground / coming back online reconnects.
  If the runtime no longer has the needed events (`cursor-unavailable`), screens reload from fresh snapshots.
- **Commands** (create, send, decide, cancel) get their IDs generated and saved on the device *before* sending. A lost
  reply leaves the command saved with a Retry button that resends the same IDs (the runtime answers with the original
  receipt). Definitive refusals (4xx other than 401/408/429) discard it. A send whose run shows up in the conversation is
  cleared automatically.
- **Capabilities**: `apiVersion` mismatches disable the runtime with an explanation; each missing capability disables its
  control with a reason (e.g. no `realtime` → refresh on demand and poll while a task runs).

## Known limitations

- Not verified against a real Clerk instance, a real runtime/Worker, or real iPhone/Android devices.
- Photo and file attachments need a desktop runtime advertising `attachments.upload`; diffs show changed paths only.
- Connector sign-in requests must be completed on the computer.
- Push notifications are native-only; the PWA has no web push and does not run agents in the background — they run on
  the computer. Delivery receipts are not checked, and Android uses the app icon as the notification icon.
- Native sign-in uses Clerk's hosted Account Portal; a native-component sign-in flow is not implemented.
- Bot avatars are a simplified native rendering (palette, rounded shape, eyes), not the desktop SVG artwork.
