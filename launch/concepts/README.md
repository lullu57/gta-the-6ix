# The 6ix landing page concepts

Run `bun launch/concepts/build.mjs` from the game root, then open `.exact/launch/choices/index.html`. On the Mac you can also double-click **Open concepts.command**. The comparison and the individual pages work from the SSD without a web server. Only **Play now** needs a running game. It opens `http://127.0.0.1:8765/` by default. Set `GAME_URL` when building to point it elsewhere.

The three pages share the film, captions, controls and credits from `launch/public`. Nothing in this folder ships with the current beta. The local gallery builds a separate copy of its dependencies and bundles the model so opening a file does not require cross-origin requests.

- **Cover** uses original generated illustrations for wide, tablet and phone screens. Sound starts only when requested.
- **Garage** renders the game's Vector GT with studio lighting. Paint changes apply to the preview only. Drag the car, use the arrow keys or press Home to reset the angle. A still replaces the model when WebGL is unavailable.
- **City map** pairs four illustrated stickers with the existing in-engine videos. The map was drawn from Toronto game roads, buildings, parks, airport data and OpenStreetMap shorelines. Dotted lines connect labels to landmarks. They are not driving routes. The keys on the postcards explain how to get started in the game. Every Play link still opens the normal start.

The source artwork and stickers were generated with OpenAI ImageGen. Typography uses the game's wordmark, Archivo and Anton. The credits on each page link to the asset and font licenses. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and the [City of Toronto](https://open.toronto.ca/open-data-licence/).

Run `bun launch/concepts/check.mjs` after building. With the local game running, `CHECK_GAME=1 bun launch/concepts/check.mjs` also verifies the Play link in a new tab.
