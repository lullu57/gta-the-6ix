# The 6ix launch page

Double-click **Open The 6ix.command** on the Exact SSD. It opens the landing page on port 8790 and reuses the game on port 8765. If the game is offline, the launcher starts it with the existing play script. Leave the Terminal open during use. The game still works directly at its original address.

For development with an existing game server, use the SSD environment and run `bun launch/serve.mjs` from the project root. Set `LAUNCH_PORT` to change the port or `GAME_URL` to point Play now to another running game. Run `bun launch/check.mjs` with the site and game running. Set `SHOTS` to an output folder for desktop and phone screenshots.

## Hosting

The public site includes an interactive multiplayer preview at `/#multiplayer`. Its two images came from two connected browsers in the separate Toronto Drive Together prototype. The cars were positioned on Bremner and photographed from two in-game cameras with the other player's name tag visible. Play now opens the solo game. The hosted signup, privacy notice and phone pairing flows are described in [the hosting guide](../hosting/README.md).

The static page and the Exact game can be hosted separately. The example below prepares static files locally with absolute social preview and game links. Supply the real HTTPS addresses before publishing. This command does not upload anything.

```sh
SITE_URL=https://example.org/ GAME_URL=https://play.example.org/ bun launch/build.mjs
```

Serve the contents of `dist/launch` on the site origin with byte ranges enabled for MP4 and M4A files. The HTML defaults to a relative `./play/` link. The loopback development server redirects that link to the game. The static build substitutes the actual game address. Use HTTPS for the game to support WebGPU.

## Film

The 24-second cut opens on Yonge with the weather changing every second. It follows the 505 on Dundas, a recorded handbrake turn alongside a staged rival at Rogers Centre, the Gardiner in traffic and a daylight flight past the CN Tower. “Last Exit East” is an original 120 BPM score with stereo game sounds and additional synthesis. The web trailer and master run at 1080p60. English sound captions are available in the web player.

The new master is in `.exact/launch/The-6ix-24s.mp4` on the SSD. Its source shots, music, title and edit scripts are in `.exact/launch/breakaway/`. The previous one-minute master remains in `.exact/launch/The-6ix-Trailer.mp4`.

The page credits the mapping, Toronto data and vehicle sources. The Archivo font license is in `public/fonts/`.
