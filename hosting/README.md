# The 6ix early access

## Public addresses

[playthe6ix.com](https://playthe6ix.com/) and the [original beta address](https://the-6ix-beta.ramim66809.workers.dev/) serve the same Worker. Each hostname has its own access cookies.

The separate `the-6ix-www` Worker redirects HTTP and HTTPS requests from `www.playthe6ix.com` to the HTTPS root domain with a 308, preserving the path and query string. It has no game assets or secrets. To update only the redirect, run `bun test www/redirect.test.mjs` and `bun run wrangler deploy --config www/wrangler.jsonc` from `hosting/`.

## Access

The landing page, trailer, multiplayer preview and privacy notice are public. **Play now** opens the mode chooser on first visit. Solo signup sets a signed, HTTP-only cookie for 30 days. The cookie only grants access to the game. It contains no email or player ID.

**Play online** opens [driver accounts](https://playthe6ix.com/account/?online=1). The original beta redirects account flows to the main site. A verified player joins an open group with up to seven other drivers. Driving and walking are shared. The simulation, traffic, races and flight stay local. The landing page stills come from the earlier prototype. The phone controller is a remote input device for one player.

Map links use `/play/?start=` with one of `flight`, `yonge`, `union` or `drift`. The signup form keeps the selection through validation and returns to that entry point. The selection is absent from the signup record and cookie. An unrecognized return address falls back to `/play/`.

## Signup records

The Worker stores registrations in a separate SQLite-backed Durable Object. Open [Cloudflare Data Studio](https://developers.cloudflare.com/durable-objects/observability/data-studio/) for the **Signups** class on the **the-6ix-beta** Worker. Select the object named `early-access`. The dashboard requires Editor access to the Worker. The app has no public signup list or address lookup.

To see the number of unique submitted addresses and how many expressed interest in updates, exclude the reserved browser test address.

```sql
SELECT COUNT(*) AS signups, COALESCE(SUM(updates_requested), 0) AS interested
FROM signups
WHERE email <> 'six-smoke-test@example.invalid';
```

The first signup stores a normalized email address, a UTC timestamp and the optional interest flag. Entries expire after 365 days. A repeated address gets identical play access without changing the original record. No marketing email is sent. Treat all entries as unverified. Verify ownership and obtain appropriate consent before adding an address to a mailing list. There is no password or account recovery flow.

Solo signups and verified accounts are independent. A submitted email never grants access to an existing profile.

## Driver accounts and public sessions

Better Auth uses the PLAYERS D1 binding. A verified account maps to one random game UUID in the players table. The generated name, temporary seat ID and validated driving data are visible to peers. The Worker checks the session at every /drive upgrade and constructs fresh identity headers for the DRIVES object. Sign-out requests immediate removal, and sockets renew every nine minutes. The first Toronto instance accommodates six groups of eight. Membership is automatic and the relay trusts client motion, so do not use it for ranked results.

Run `bun run keys` for independent guest and account signing keys. Preserve both across deployments. Keep GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the ignored deployment secrets file next to the signing keys. Register `https://playthe6ix.com/api/auth/callback/google` as the OAuth redirect URI. The Worker exposes only the sign-in methods configured for the current environment.

Production uses `LOGIN_MAIL=cloudflare` to send five-minute codes from `codes@login.playthe6ix.com`. This requires the sending domain to be enabled and Cloudflare's recipient mode to be `arbitrary`. If delivery becomes restricted, set `LOGIN_MAIL` to `disabled` in `wrangler.jsonc` and redeploy to keep Google sign-in available on its own. The local dev command simulates delivery in Wrangler's local mailbox. Never use remote email bindings in local tests.

## Phone pairing

Press **K** and scan the QR code. The phone can use cellular data and skips signup. The QR grant is valid for two minutes and can be paired only once. Manual pairing uses `/controller/` on the same site. Enter an email there if prompted, then the six digits from the game. Keep the game in the foreground. The local launchers still use the LAN relay.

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

The browser test registers the reserved address above. It checks the public preview, trailer playback, media ranges, the default Play link and the journey from the map through signup to Yonge and Dundas. It also tests returning access, guest QR pairing, acceleration and invitation replay. An optional second argument saves screenshots with the QR and pairing digits obscured.

Run `bun hosting/check-flight.mjs http://127.0.0.1:9180` to exercise the game itself in a landscape WebKit touch viewport. It drives, switches between street and flight three times, visits both airports and checks the cockpit, approach and mobile asset requests. The optional second argument saves screenshots. The timings include input and two animation frames. Check separately on a physical iPhone for Safari reloads under memory pressure.

After replacing car models, regional maps or material images, run `bun scene/mobile-assets.mjs` from the repository root before building. Commit the regenerated phone assets with their source changes.
