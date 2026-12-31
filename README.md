# Utrecht on foot

Walk or cycle through the real streets of Utrecht, in your browser. The plan is in the [roadmap](https://github.com/lafeber/utrecht/issues/23).

## Run

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:8080
```

`npm run build` writes the site to `dist/`; `netlify.toml` does that on Netlify. Opening `index.html` as a file no longer works.

## Where things are

| Folder          | What                                                                                    |
| --------------- | --------------------------------------------------------------------------------------- |
| `src/main.js`   | Start-up and the frame loop                                                             |
| `src/state.js`  | The little state that modules share: mode, world origin, focus                          |
| `src/world/`    | Streams 200 m tiles; `worker/` turns open data into geometry, away from the main thread |
| `src/render/`   | Renderer, sky, sun, materials, loading of models and textures                           |
| `src/props/`    | Shapes of trees, lamps, posts and bikes                                                 |
| `src/player/`   | Movement, input, handlebars                                                             |
| `src/ui/`       | Map, places, street sign, credits                                                       |
| `src/people.js` | Passers-by                                                                              |

Coordinates: metres, x runs east, y up, z south, around an origin in the Dutch RD grid. `cls(x, z)` tells what is on the ground at half-metre precision.

## Adding a model or texture

1. Put the original in `assets/models/` (`.glb`, `.gltf`) or `assets/textures/` (`.png`, `.jpg`; name data maps `_normal`, `_rough`, `_ao`).
2. Credit it in `src/credits.json`: maker, address, licence, what was changed, and `"files": ["textures/brick.png"]`.
3. Run `npm run assets` and `npm run credits`, and commit the results. `npm test` fails if a file has no credit.
4. Use it with `loadModel('name')` or `loadTexture('name')` from `src/render/assets.js`.

## Test views

Eight fixed spots, listed in `src/shots.json`, always look the same for the same code and map data. Open one with `/?shot=domplein`, or photograph them all with `npm run build && npm run shots` (needs Chrome). On every pull request a workflow puts them side by side with the previous version; the pictures live on the `test-views` branch.

## Data

- Ground, water, trees, lamp posts and bollards: BGT through PDOK, as it is today.
- Buildings: 3DBAG LoD 2.2. Build year and height choose the brick, windows and roof.
- Street names and addresses: PDOK Locatieserver.
- Invented: windows, doors, shops, people, parked bikes, tree shapes.

Who made what is in [CREDITS.md](CREDITS.md), and in the game under "All credits".
