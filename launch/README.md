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

## Map and film

Scroll down from the illustrated cover or choose **Scroll into Toronto**. The Distillery chase pulls back into a postcard during the overhead shot at 3.70 seconds. The transition follows the video clock. **Skip to map**, the direct link `/#map`, reduced motion and data saver all bypass the opening chase. Sound starts off. The full trailer loads on demand.

Pick a map sticker to watch a short scene, then choose the red action below the postcard. The game accepts four named starts via `/play/?start=`. The same selection survives first-time signup.

| Sticker | Start | In the game |
| --- | --- | --- |
| Distillery District | `drift` | Mill Street. Explore the pedestrian lanes on foot. The race in the film is staged. |
| Yonge & Dundas | `yonge` | Driving on Yonge near the intersection |
| Union Station | `union` | Line 1 platform, with the car on Front Street |
| CN Tower | `flight` | Dash 8 on the Billy Bishop runway |

The cover's **Play now** button still starts at Bremner. To exercise these entry points and the ordinary and unknown defaults, run `bun scene/check-starts.mjs` against the running game.

The public 27.65-second film uses the latest Distillery and Gardiner camera match and a blue-hour flight. It runs at 1080p60 with stereo effects and English captions. The four postcard clips use the same edit. To reproduce the public media on the Exact SSD, run `bash launch/render-media.sh` with FFmpeg and cwebp installed. Only the picture stream from the private master and the separate `know-fx.wav` effects stem go into the encodes. Keep the private music mixes outside the web root.

The cover illustrations and map stickers were made with OpenAI ImageGen. The map was drawn from game data and OpenStreetMap shorelines. The dotted route is illustrative. See the page credits for map data, Toronto data and vehicle sources. The Archivo font license is in `public/fonts/`.
