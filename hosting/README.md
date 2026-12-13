# The 6ix private beta

Open the beta in a desktop browser, enter the invitation key, then choose **Play now**. Press **K** and scan the QR code with the phone camera. The invitation lasts two minutes. The phone can use cellular data. Keep the game in the foreground and rotate the phone to landscape.

For manual pairing, open `/controller/` on the same site, enter the beta key there, then type the six digits shown in the game. The QR route grants access to the controller for one invitation without sharing the beta key. The game and controller use same-origin HTTPS and secure WebSockets. The local city launchers still use the LAN relay.

## Build and deploy

From the Toronto checkout, select the Exact engine as described in the root README. Run the following with the SSD mounted.

```sh
bun exact.mjs web-build
cd hosting
bun install --frozen-lockfile
bun run keys
bun run dev
```

The development Worker binds to loopback on port 9180. Use the development invitation from the ignored `.dev.vars` file. Production keys live outside the web assets in `../.exact/hosting/secret.json`. Running the key setup again preserves existing keys. For an existing deployment, use its existing secrets. Creating new ones on a fresh checkout and deploying them will invalidate existing invitations and sessions.

Run the following from this directory to update the Worker on the signed-in Cloudflare account.

```sh
bun run wrangler whoami
bun run wrangler deploy --dry-run
bun run deploy
```

Share only `../.exact/hosting/access-key.txt` with invited players. Keep the whole secret file private. The invitation key unlocks the site. A separate signing key authenticates seven-day browser sessions and two-minute QR grants. Rotate both keys to revoke all existing sessions.

## How it runs

The staging script combines the launch page at `/`, the Exact build at `/play/`, and the phone UI at `/controller/`. It excludes development metadata, splits large assets, and writes the chunk manifest outside the static directory. The Worker checks authorization before any asset lookup and streams the original model and trailer at their usual URLs. Byte ranges support video seeks. There is no separate storage bucket.

One Durable Object handles the small private beta. It pairs games and phones, consumes invitations once, and releases stale connections. The hosted flight feed requests only the Toronto area and shares the local filtering logic. If the upstream service is unavailable the game uses simulated aircraft.

## Verification

From the repository root, run `bun test hosting/ scene/live-air.test.mjs scene/phone-relay.test.mjs`. For the end-to-end check, install the Chromium and WebKit browsers used by the Exact checkout. Set `WEBKIT_ROOT` to the directory containing `pw_run.sh` only if using a separate WebKit installation.

```sh
set -a
source hosting/.dev.vars
set +a
bun hosting/check.mjs http://127.0.0.1:9180
unset BETA_KEY SESSION_KEY
```

For the deployed check, supply only the production `BETA_KEY` in the environment and pass the HTTPS origin. The check reads the actual QR image, accelerates the desktop car from mobile WebKit, verifies the phone cannot download the game, and checks that a second scan is refused. An optional second argument saves screenshots with the QR code and pairing digits obscured.
