# The 6ix early access

## Public addresses

[playthe6ix.com](https://playthe6ix.com/) and the [original beta address](https://the-6ix-beta.ramim66809.workers.dev/) serve the same Worker. Each hostname has its own access cookies.

The separate `the-6ix-www` Worker redirects HTTP and HTTPS requests from `www.playthe6ix.com` to the HTTPS root domain with a 308, preserving the path and query string. It has no game assets or secrets. To update only the redirect, run `bun test www/redirect.test.mjs` and `bun run wrangler deploy --config www/wrangler.jsonc` from `hosting/`.

## Access

The landing page, trailer, multiplayer preview and privacy notice are public. [Play now](https://playthe6ix.com/play/) offers Google and a one-time email code on the same screen. Either method signs in or creates a verified driver account. Returning players with an active session go straight to the choice of **Play solo** or **Play online**. The [account page](https://playthe6ix.com/account/) offers the same choice and a sign-out link.

Solo play runs without a public drive connection. The hosted game still needs internet access to sign in and fetch assets. Online play pairs up to eight drivers for shared driving and walking. Traffic, races and flight stay local. The multiplayer preview uses illustrations. The trailer shows gameplay.

When stopped, open **Garage** or press **V** to pick a car and paint. Other drivers see the model, finish and track wing immediately, including when the car is parked. The first new driver starts with a red Vector GT. The room suggests an unused finish for each newcomer without a saved colour. Friends can choose matching colours. The garage remembers choices on this browser.

Map links use `/play/?start=` with one of `flight`, `yonge`, `union` or `drift`. Both sign-in methods preserve the selected start. The mode links append `online=0` or `online=1`. The Worker checks the verified session before serving either game page. A ten-minute signed cookie tied to that session speeds up asset requests. The Worker rechecks the session when the cookie expires.

## Historical signup records

The previous solo form is retired. The Worker no longer accepts `/signup` requests or guest cookies. New sign-ins go to Better Auth. They do not enroll players in marketing.

The Worker retains earlier registrations in a separate SQLite-backed Durable Object. Open [Cloudflare Data Studio](https://developers.cloudflare.com/durable-objects/observability/data-studio/) for the **Signups** class on the **the-6ix-beta** Worker. Select the object named `early-access`. The dashboard requires Editor access to the Worker. The app has no public signup list or address lookup.

To see the number of unique submitted addresses and how many expressed interest in updates, exclude the reserved browser test address.

```sql
SELECT COUNT(*) AS signups, COALESCE(SUM(updates_requested), 0) AS interested
FROM signups
WHERE email <> 'six-smoke-test@example.invalid';
```

Earlier entries include a normalized email address, first signup time and update preference. They expire after 365 days. These addresses are unverified and confer no account access. Verify ownership and obtain consent before sending updates.

## Driver accounts and public sessions

Better Auth uses the PLAYERS D1 binding. A verified account maps to one random game UUID in the players table. The generated name, temporary seat ID and validated driving data are visible to peers. The Worker checks the session at every /drive upgrade and constructs fresh identity headers for the DRIVES object. Sign-out requests immediate removal, and sockets renew every nine minutes. The first Toronto instance accommodates six groups of eight. Membership is automatic and the relay trusts client motion, so do not use it for ranked results.

Run `bun run keys` for independent asset and account signing keys. Preserve both across deployments. Keep GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the ignored deployment secrets file next to the signing keys. Register `https://playthe6ix.com/api/auth/callback/google` as the OAuth redirect URI. The Worker exposes only the sign-in methods configured for the current environment.

Production uses `LOGIN_MAIL=cloudflare` to send five-minute codes from `codes@login.playthe6ix.com`. This requires the sending domain to be enabled and Cloudflare's recipient mode to be `arbitrary`. If delivery becomes restricted, set `LOGIN_MAIL` to `disabled` in `wrangler.jsonc` and redeploy to keep Google sign-in available on its own. The local dev command simulates delivery in Wrangler's local mailbox. Never use remote email bindings in local tests.

## Phone pairing

Press **K** and scan the QR code. The phone can use cellular data and skips sign-in. The QR grant is valid for two minutes and can be paired only once. Manual pairing uses `/controller/` on the same site. Sign in there if prompted, then enter the six digits from the game. Keep the game in the foreground. The local launchers still use the LAN relay.

## Build and deploy

Select the Exact checkout as described in the root README. From the Toronto checkout, run the following with the SSD mounted.

```sh
bun exact.mjs web-build
cd hosting
bun install --frozen-lockfile
bun run keys
bun run dev
```

The local Worker binds to loopback on port 9180. Local development uses independent signing keys in the ignored `.dev.vars`. The private deployment file `../.exact/hosting/session.json` holds both production signing keys and any Google OAuth credentials. Initial setup reuses the previous guest key if available. Never publish either file. Rotating a signing key invalidates its existing sessions.

From this directory, deploy to the intended Cloudflare account with the following commands.

```sh
bun run wrangler whoami
bun run wrangler d1 migrations apply PLAYERS --remote
bun run stage
bun run wrangler deploy --dry-run
bun run deploy
```

Staging builds the public allowlist only from `launch/public/`. Keep private files out of that folder. The game and controller remain behind the Worker. Large models, MP4 clips and M4A audio use the Worker's byte-range handler. The phone relay and signup list have separate Durable Object bindings and migrations.

## Verification

With `bun run dev` running locally, run `bun hosting/check-accounts.mjs http://127.0.0.1:9180` from the project root. It uses synthetic addresses and simulated mail to test code entry, sessions, two browsers sharing a drive, and sign-out. The optional second argument saves screenshots. It never completes a real Google login.

From the repository root, run `bun test hosting/ scene/live-air.test.mjs scene/phone-relay.test.mjs`. With Chromium and WebKit installed for the Exact checkout, run `bun hosting/check.mjs http://127.0.0.1:9180` or supply the deployed HTTPS origin. Set `WEBKIT_ROOT` to the directory containing `pw_run.sh` only for a custom WebKit installation.

The browser test checks the public preview, trailer playback, media ranges and sign-in from the map. On HTTPS it stops there without sending mail. On local Wrangler it signs in with a simulated code, starts a solo drive at Yonge and Dundas, checks the existing session and tests QR pairing, acceleration and invitation replay. An optional second argument saves screenshots with pairing details obscured. Run these browser checks one at a time so each reads its own simulated message.

Run `bun hosting/check-flight.mjs http://127.0.0.1:9180` to exercise the game itself in a landscape WebKit touch viewport. It drives, switches between street and flight three times, visits both airports and checks the cockpit, approach and mobile asset requests. The optional second argument saves screenshots. The timings include input and two animation frames. Check separately on a physical iPhone for Safari reloads under memory pressure.

After replacing car models, regional maps or material images, run `bun scene/mobile-assets.mjs` from the repository root before building. Commit the regenerated phone assets with their source changes.
