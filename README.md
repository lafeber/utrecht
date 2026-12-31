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
| `scripts/city/` | Bakes the finished city: terrain, wharves, walls and a light version for the distance   |
| `src/props/`    | Shapes of trees, lamps, posts and bikes                                                 |
| `src/player/`   | Movement, input, handlebars                                                             |
| `src/water/`    | Live waves around the player, splashes, sloops and ducks                                |
| `src/ui/`       | Map, places, street sign, credits                                                       |
| `src/people.js` | Passers-by                                                                              |

Coordinates: metres, x runs east, y up, z south, around an origin in the Dutch RD grid. `cls(x, z)` tells what is on the ground at half-metre precision.

## The finished city

The centre and the ring around it (3.4 by 2.8 km) are baked beforehand, with real heights, wharves, bridges you can pass under and passages through buildings. The workflow **City** fetches the open data, bakes it and puts the result on the branch `city-2` (the number is `VERSION` in `src/world/format.js`). `npm run dev` and `npm run build` copy that to `public/city`; `npm run city` fetches it again after a change. Everywhere else, and when that branch cannot be reached, tiles are made live in the browser, flat as before.

Run the workflow by hand to refresh the data (Actions, City, Run workflow) and then build the site again. To work on the baker with data of your own:

```sh
node scripts/raw.mjs raw 682 2278 684 2280       # tile numbers: RD metres / 200
node scripts/extra.mjs extra 682 2278 684 2280   # aerial photo and uses of buildings
node scripts/bake.mjs raw public/city extra
```

## Facades, roofs and landmarks

Windows are one flat triangle each, but the shader follows the line of sight into the wall: to the frame, the glass and a room behind it. What sticks out (gables, cornices, awnings, chimneys, dormers) is made by `scripts/city/trim.mjs`, after the age, size and use of each building. The Domtoren is a model of its own in `scripts/city/landmarks.mjs`; stand near it and press E to go up.

## Water

Around the player lies a square of 32 by 32 m with live waves, in cells of 12.5 cm and steps of 1/60 s (`src/water/field.js`). `waterHeight(x, z, t)` gives the height anywhere; the picture, the swimmer, the sloops and the ducks all use it. Reflections are a second, half-size picture of the scene from below the water; a slow machine gives that up first. Phones reflect only the sky. The depth is a guess: `DEPTH` in `src/config.js`.

## Adding a model or texture

1. Put the original in `assets/models/` (`.glb`, `.gltf`) or `assets/textures/` (`.png`, `.jpg`; name data maps `_normal`, `_rough`, `_ao`).
2. Credit it in `src/credits.json`: maker, address, licence, what was changed, and `"files": ["textures/brick.png"]`.
3. Run `npm run assets` and `npm run credits`, and commit the results. `npm test` fails if a file has no credit.
4. Use it with `loadModel('name')` or `loadTexture('name')` from `src/render/assets.js`.

## Scanned surfaces and skies

Brick, tiles, paving, grass and skies are photographs from Poly Haven, listed in `src/materials.json`. Their order there is the number the shaders use in `scan(number, ...)`. To change one: edit the list, credit it in `src/credits.json` and run `node scripts/materials.mjs`, which fetches everything and writes `src/assets/scans/`. Until the scans are in, the game shows every surface in its mean colour.

## Test views

Sixteen fixed spots, listed in `src/shots.json`, always look the same for the same code and map data. Open one with `/?shot=domplein`, or photograph them all with `npm run build && npm run shots` (needs Chrome). On every pull request a workflow puts them side by side with the previous version; the pictures live on the `test-views` branch.

## Data

- Ground, water, trees, lamp posts and bollards: BGT through PDOK, as it is today.
- Heights of streets, wharves and bridges: AHN, half a metre fine, through PDOK.
- Buildings: 3DBAG LoD 2.2. Build year and height choose the brick, windows and roof.
- Street names and addresses: PDOK Locatieserver.
- Roof colours: the aerial photo of Beeldmateriaal Nederland, through PDOK. Shops and cafes: the BAG says where; the names are invented.
- Invented: gables, cornices, chimneys, dormers, awnings, rooms, cellar doors, railings, windows, doors, shops, people, parked bikes, tree shapes.

Who made what is in [CREDITS.md](CREDITS.md), and in the game under "All credits".
