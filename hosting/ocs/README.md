# Open City Streets

The [city hub](https://opencitystreets.com/#next) runs on its own Cloudflare Worker. Share `/toronto` for solo or multiplayer and `/new-york`, `/san-francisco`, `/dubai`, `/beirut` or `/calgary` for solo driving and flying. All six routes use the same driver account on playthe6ix.com. The hub's `/account` link opens the account page. See [shared accounts and city activity](../README.md#shared-accounts-and-city-activity) for the profile handoff and the private report.

Use `/#request` to suggest a new city and `/contribute` for the [contribution guide](../../CONTRIBUTING.md).

The hub and Toronto share the [consent form](../../launch/public/cities.js), [submission handler](../city-waitlist.js) and [city waitlist](../README.md#city-waitlist). The form saves one request per email and city, independently of driver accounts. Sending launch announcements is a separate step.

## Run locally

From the repository root, run `cd scene && bun install --frozen-lockfile` to install Three.js. Then run the commands below from `hosting/`. Staging bundles the globe with [Natural Earth coastlines](world/land-data/README.md) and copies the public site files, licenses and illustrations into `ocs/.build/assets`. Rerun staging after editing the frontend. The trailer streams from Toronto when opened. This standalone preview opens the production game when you follow a city link.

```sh
bun install --frozen-lockfile
bun ocs/stage.mjs
bun run wrangler d1 migrations apply PLAYERS --config ocs/wrangler.jsonc --env "" --local
bun run wrangler dev --config ocs/wrangler.jsonc --env "" --local --ip 127.0.0.1 --port 9182
```

Run the tests in another terminal from `hosting/`. Browser checks use the [game checkout](../../README.md#run-a-local-game) and its Playwright browsers. Only the local Worker at port 9182 receives synthetic submissions. The script intercepts writes against deployed sites.

```sh
bun test
bun ocs/check.mjs http://127.0.0.1:9182 ocs/.build/shots
BROWSER=webkit bun ocs/check.mjs http://127.0.0.1:9182
```

## Test both sites together

Build all six games using the [hosting guide](../README.md#build-and-deploy). Run the following commands from `hosting/`. The two local Workers use different hostnames and share one local database.

```sh
bun run keys
bun run stage
bun ocs/stage.mjs
bun run wrangler d1 migrations apply PLAYERS --local --persist-to "$PWD/.wrangler/world-state"
```

Start the game and hub in separate terminals, both from `hosting/`.

```sh
bun run wrangler dev --local --ip 127.0.0.1 --persist-to "$PWD/.wrangler/world-state" --port 9190 \
  --infer-origin-from-routes=false --var LOGIN_MAIL:cloudflare --var HUB_ORIGIN:http://localhost:9192
```

```sh
bun run wrangler dev --local --ip 127.0.0.1 --persist-to "$PWD/.wrangler/world-state" --port 9192 \
  --config ocs/wrangler.jsonc --env "" --var GAME_ORIGIN:http://127.0.0.1:9190
```

Run `bun check-worlds.mjs` from `hosting/` while the simulated mailbox is idle. The check signs in once with a simulated email, drives and flies in each regional city, opens Toronto, verifies the shared profile and signs out.

## Deploy

Apply all [game migrations](../migrations/), including 0005 and 0006, to the shared PLAYERS database and deploy the [game Worker](../README.md#build-and-deploy) first. Stage the hub with the default six-city links. The legacy `--waitlist` option is only for the older Toronto-only Worker. Deploy with `--env domains` to keep both hub hostnames attached. The www hostname redirects to the apex.

```sh
bun ocs/stage.mjs
bun run wrangler deploy --config ocs/wrangler.jsonc --env domains --dry-run
bun run wrangler deploy --config ocs/wrangler.jsonc --env domains
bun ocs/check.mjs https://opencitystreets.com
bun check-worlds.mjs https://opencitystreets.com https://playthe6ix.com
```

The production checks simulate form submissions and stop at sign-in. They check the city destinations and anonymous access restrictions without sending verification emails.

The [Toronto artwork and trailer](../../launch/README.md#map-and-film) are reused here. The Calgary illustration was generated for this page with OpenAI image generation and encoded as WebP. City illustrations are promotional art. See the [project notices](../../NOTICES.md#models-artwork-and-fonts).
