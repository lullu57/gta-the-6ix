# Open City Streets

The [city hub](https://open-city-streets.ramim66809.workers.dev/) runs on its own Cloudflare Worker. It sends players to [Toronto](https://playthe6ix.com/play/) through `/toronto`. Only the existing Toronto site handles game access, sign-in and multiplayer.

Share `/new-york`, `/san-francisco`, `/dubai`, `/beirut` or `/calgary` to open the waitlist with a city selected. Use `/#request` for a different city and `/contribute` for the [contribution guide](../../CONTRIBUTING.md).

The hub and Toronto share the [consent form](../../launch/public/cities.js), [submission handler](../city-waitlist.js) and [city waitlist](../README.md#city-waitlist). A signup saves one request per email and city. Sending launch announcements is a separate step.

## Run locally

Run these commands from `hosting/` with Bun installed. Staging copies a fixed list of site files, font licenses and illustrations into `ocs/.build/assets`. Rerun the staging command after editing the frontend. The trailer streams from Toronto when opened.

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

## Deploy

The production D1 binding uses the existing Toronto database with migration 0004 applied. Both configurations target the same Worker. Use the empty environment for the initial workers.dev deployment. Once the domain is registered and the zone is active, use `domains` for the cutover and subsequent deployments to keep both hostnames attached. The www hostname redirects to the apex.

```sh
bun ocs/stage.mjs
bun run wrangler deploy --config ocs/wrangler.jsonc --env domains --dry-run
bun run wrangler deploy --config ocs/wrangler.jsonc --env domains
bun ocs/check.mjs https://opencitystreets.com
```

The [Toronto artwork and trailer](../../launch/README.md#map-and-film) are reused here. The Calgary illustration was generated for this page with OpenAI image generation and encoded as WebP. City illustrations are promotional art. See the [project notices](../../NOTICES.md#models-artwork-and-fonts).
