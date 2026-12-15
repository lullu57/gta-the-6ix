# Georgian office sources

This independent game has no affiliation with or endorsement from Georgian, its portfolio companies or Madalin Mihailescu.

## Office and games

- [Georgian’s contact page](https://georgian.io/contact) identifies the Toronto address. The [building brochure](https://urbanretailtoronto.com/code/wp-content/uploads/2026/07/2-St.-Clair-Avenue-West-Brochure.pdf) informed the street entrance.
- [Georgian’s office photos](https://georgian.io/careers), [meeting room photos](https://georgian.io/transferred-learnings) and [Linebox’s project](https://www.linebox.ca/work/georgian-partners) informed the room finishes and layout. Two private walkthrough videos were reviewed from start to finish. They informed the curved boardroom and window corridor on 14, the spiral landing, café seating, kitchens, floral mural and order of the two games tables. The south-facing views by the Fiix sign and the café also informed the ribbed tower, rooftop equipment, street and residential buildings. The nearby buildings are modeled in 3D. The far skyline is a procedurally drawn panorama. Building sizes, placements, traffic and distant silhouettes are estimates. The events are fictional. The game does not include private images, recordings or identifying file metadata from the walkthroughs.
- The [published portfolio](https://georgian.io/portfolio) informs the portfolio wall. The [portfolio credits](georgian-portfolio.md) list artwork sources and limitations. A Recent label in the directory does not establish a fund vintage.
- [Georgian’s website](https://georgian.io/) informed the blue and white palette. The handheld-style [pixel illustrations and icons](../deck/georgian-rush-art.js), game logo and [eleven fictional startup marks](../deck/georgian-identities.js) were drawn for this project. The [simulation](../deck/georgian-economy.js) defines the fictional prices, capacities, deals and payouts. None describe actual investment returns, Georgian policies, advice or live markets.

## Table tennis opponent

The match is fictional. [Georgian’s CTO profile](https://georgian.io/team/madalin-mihailescu) shows the supplied portrait of Madalin Mihailescu at higher resolution. A [Data Driven VC panel](https://www.newsletter.datadrivenvc.io/p/who-should-own-the-tech-stack-investors-vs-engineers) provided a second view for comparison. The profile and hair behind the ears are estimates. The movement is generated from ball position, racket reach and footwork. No performance was recorded from him.

The [Blender Studio Human Base Meshes bundle](https://download.blender.org/demo/asset-bundles/human-base-meshes/) supplies the CC0 realistic animation head and eyes. The exporter keeps the head above the collar and converts it to metres at runtime. A custom fit places the brow, eyes, nose, lips, jaw and hair. The game needs no webcam or remote inference.

For character art background, see [Maxis on fitting a shared base head](https://media.gdcvault.com/gdc2015/presentations/Nair_Sri_InnovationsInSims4CharacterCreator_GDC15.pdf#page=71) and [Epic’s digital human rendering notes](https://dev.epicgames.com/documentation/en-us/unreal-engine/digital-humans?application_version=4.27). The game uses its own Three.js materials. Blender bakes short-range visibility with 64 rays per vertex. Window lighting, skin detail, eye reflections and contact shadows are evaluated in the scene. The head and torso share 48 positions, normals and skin tones at the collar. The throat gradually follows the rotation of the shoulders as it approaches this edge. The face stays rigid, and the shirt meets the neck without a second overlapping cylinder. During a match the camera uses the denser surface for the close-up and switches to the base triangle list as it pulls away.

The game ships the mesh and an RGB color per opponent vertex. To rebuild locally, open the v1.4.1 bundle with Blender and run the exporter as shown below. The second command requires Node, FFmpeg and a local copy of the corresponding 2400 × 3600 portrait. Keep the original outside the repository. Run both from the repository root. A change to the mesh, vertex order or opponent proportions requires rebaking the colors.

```sh
blender -b --factory-startup --disable-autoexec /path/to/human_base_meshes_bundle.blend --python-exit-code 1 --python scene/export-georgian-head.py
node scene/bake-georgian-opponent.mjs /path/to/portrait.jpg
```
