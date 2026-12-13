# The 6ix launch page

Double-click **Open The 6ix.command** on the Exact SSD. It opens the landing page on port 8790 and reuses the game on port 8765. If the game is offline, the launcher starts it with the existing play script. Leave the Terminal open during use. The game still works directly at its original address.

For development with an existing game server, use the SSD environment and run `bun launch/serve.mjs` from the project root. Set `LAUNCH_PORT` to change the port or `GAME_URL` to point Play now to another running game. Run `bun launch/check.mjs` with the site and game running. Set `SHOTS` to an output folder for desktop and phone screenshots.

## Hosting

The static page and the Exact game can be hosted separately. The example below prepares static files locally with absolute social preview and game links. Supply the real HTTPS addresses before publishing. This command does not upload anything.

```sh
SITE_URL=https://example.org/ GAME_URL=https://play.example.org/ bun launch/build.mjs
```

Serve the contents of `dist/launch` on the site origin with byte ranges enabled for MP4 and M4A files. The HTML defaults to a relative `./play/` link. The loopback development server redirects that link to the game. The static build substitutes the actual game address. Use HTTPS for the game to support WebGPU.

## Film

The trailer uses recorded gameplay and in-engine camera paths. “Last Exit East” is an original instrumental at 120 BPM with stereo effects from the game and additional synthesis. The web version runs at 1080p30 with English sound captions. The 1080p60 master, source clips, stems, title animation and edit scripts are kept in `.exact/launch/` on the SSD. The previous reel is unchanged.

Mapping, Toronto data, vehicle and type credits are in the page's Credits dialog. The original font licenses are included under `public/fonts/`.
