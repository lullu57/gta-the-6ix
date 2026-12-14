# The 6ix launch page

Double-click **Open The 6ix.command** on the Exact SSD. It opens the landing page on port 8790 and reuses the game on port 8765. If the game is offline, the launcher starts it with the existing play script. Leave the Terminal open during use. The game still works directly at its original address.

For development with an existing game server, use the SSD environment and run `bun launch/serve.mjs` from the project root. Set `LAUNCH_PORT` to change the port or `GAME_URL` to point Play now to another running game. Run `bun launch/check.mjs` with the site and game running. Set `SHOTS` to an output folder for desktop and phone screenshots.

For private review, the loopback server uses `.exact/launch/preview/trailer.mp4` for **Watch trailer** and the download link when the file exists. Use a cut with the same timing as the captions. The standalone static build uses the effects-only `launch/public/media/trailer.mp4`.

The [hosted trailer](https://playthe6ix.com/media/trailer.mp4) plays Drake’s “Know Yourself” (explicit) with game effects on both Play the 6ix and Open City Streets. Both sites use the same 1080p60 picture and music credit. The approved release file lives outside Git at `.exact/launch/release/trailer.mp4`. Keep review cuts separate. See [hosting](../hosting/README.md#gameplay-trailer) for deployment.

## Hosting

The public site includes an interactive multiplayer preview at `/#multiplayer`. Switch between Ace and River to see the two illustrated views of the Gardiner. **Watch trailer** opens the gameplay film without requiring sign-in.

Share [the city picker](https://opencitystreets.com/#next) to play any of the six cities. The [city request form](https://playthe6ix.com/#request) is for new destinations. Requests go to the same-origin Worker and its [private database](../hosting/README.md#city-waitlist). The standalone static preview only shows the form.

Share [Claim your username](https://playthe6ix.com/#claim) to open the name checker directly. Availability is public. Claiming or changing a name requires a verified account and confirmation. Standalone previews link to the hosted site for claims. Use the local Worker in [the hosting guide](../hosting/README.md) to test real claims with simulated accounts.

On the hosted site, **Play now** opens `/play/` with Google and email code sign-in on one screen. Signed-in players choose solo or online. Solo play skips the public session and still requires a connection to load the game. See [the hosting guide](../hosting/README.md) for account and phone pairing details.

The static page and the Exact game can be hosted separately. The example below prepares static files locally with absolute social preview and game links. Supply the real HTTPS addresses before publishing. This command does not upload anything.

```sh
SITE_URL=https://example.org/ GAME_URL=https://play.example.org/ bun launch/build.mjs
```

Serve the contents of `dist/launch` on the site origin with byte ranges enabled for MP4 and M4A files. The HTML defaults to a relative `./play/` link. The loopback development server redirects that link to the game. The static build substitutes the actual game address. Use HTTPS for the game to support WebGPU.

## Map and film

The illustrated cover moves the skyline, car and lettering separately as you scroll or move the pointer. Scroll down or choose **Scroll into Toronto** to see Yonge & Dundas fill the screen. The shot pulls back into a postcard at 1.77 seconds, timed to the video. **Skip to map**, the direct link `/#map`, reduced motion and data saver all bypass the opening film. Sound starts off. The full trailer loads on demand.

Pick any sticker to change the scene in place. **Expand preview** opens a larger player at the same point in the clip. Choose **Back to map** or press Escape to return to your selection. The action below either player starts the game at that location via `/play/?start=`. The selection carries through sign-in and mode choice.

| Sticker | Start | In the game |
| --- | --- | --- |
| Yonge & Dundas | `yonge` | Driving on Yonge near the intersection |
| Distillery District | `drift` | Mill Street. Explore the pedestrian lanes on foot. The race in the film is staged. |
| Union Station | `union` | Line 1 platform, with the car on Front Street |
| CN Tower | `flight` | Dash 8 on the Billy Bishop runway |

The cover's **Play now** button still starts at Bremner. To exercise these entry points and the ordinary and unknown defaults, run `bun scene/check-starts.mjs` against the running game.

The 27.65-second film uses the latest Distillery and Gardiner camera match and a blue-hour flight. The four postcard clips use the same edit. To reproduce the effects-only film and postcards on the Exact SSD, run `bash launch/render-media.sh` with FFmpeg and cwebp installed. Only the picture stream from the private master and the separate `know-fx.wav` effects stem go into those encodes.

The cover, city postcards, multiplayer illustrations and map stickers were made with OpenAI ImageGen. The map was drawn from game data and OpenStreetMap shorelines. The dotted route is illustrative. See the page credits for map data, Toronto data and vehicle sources. The Archivo and Mr Dafoe font licenses are in `public/fonts/`.
