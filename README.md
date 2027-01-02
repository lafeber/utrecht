# Utrecht on foot

Walk or cycle through the real streets of Utrecht, in your browser. The plan is in the [roadmap](https://github.com/lafeber/utrecht/issues/23).

## Run

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:8080
```

`npm run build` writes the site to `dist/`. It works from any folder on any host for plain files. The workflow **Publish** puts it on GitHub Pages (https://lafeber.github.io/utrecht/) after every change on `main` and after every new bake; for that, the source under Settings → Pages must be "GitHub Actions". `netlify.toml` does the same on Netlify. Opening `index.html` as a file no longer works.

## Where things are

| Folder          | What                                                                                    |
| --------------- | --------------------------------------------------------------------------------------- |
| `src/main.js`   | Start-up and the frame loop                                                             |
| `src/state.js`  | The little state that modules share: mode, world origin, focus                          |
| `src/world/`    | Streams 200 m tiles; `worker/` turns open data into geometry, away from the main thread |
| `src/render/`   | Renderer, sky, sun, materials, loading of models and textures                           |
| `scripts/city/` | Bakes the finished city: terrain, wharves, walls and a light version for the distance   |
| `src/props/`    | Shapes of trees, street furniture, bikes and vehicles, and who of them is drawn nearby  |
| `src/life/`     | People, cyclists, animals, buses, trams and trains                                      |
| `src/player/`   | Movement, input, your bike and your body                                                |
| `src/water/`    | Live waves around the player, splashes, boats and ducks                                 |
| `src/ui/`       | Map, places, street sign, credits                                                       |

Coordinates: metres, x runs east, y up, z south, around an origin in the Dutch RD grid. `cls(x, z)` tells what is on the ground at half-metre precision.

## The finished city

The centre and the ring around it (3.4 by 2.8 km) are baked beforehand, with real heights, wharves, bridges you can pass under and passages through buildings. The workflow **City** fetches the open data, bakes it and puts the result on the branch `city-3` (the number is `VERSION` in `src/world/format.js`). `npm run dev` and `npm run build` copy that to `public/city`; `npm run city` fetches it again after a change. Everywhere else, and when that branch cannot be reached, tiles are made live in the browser, flat as before.

Run the workflow by hand to refresh the data (Actions, City, Run workflow) and then build the site again. To work on the baker with data of your own:

```sh
node scripts/raw.mjs raw 682 2278 684 2280       # tile numbers: RD metres / 200
node scripts/extra.mjs extra 682 2278 684 2280   # aerial photo and uses of buildings
node scripts/bake.mjs raw public/city extra
```

## Facades, roofs and landmarks

Where windows and doors are is worked out in one place, `src/world/layout.js`. From afar the shader of the wall draws them and follows the line of sight into the wall: to the frame, the glass and a room behind it. Within some 48 m the wall leaves holes, and real windows, doors and shop fronts from `src/props/joinery.js` stand in them (`src/world/windows.js`). What sticks out (gables, cornices, awnings, chimneys, dormers) is made by `scripts/city/trim.mjs`, after the age, size and use of each building. The Domtoren is a model of its own in `scripts/city/domtoren.mjs`; stand near it and press F to go up. Buildings whose stone or brick we know are in `LOOKS` in `src/world/landmarks.js`.

Utrecht Centraal is put together in `scripts/city/station.mjs`: 3DBAG has no model of its hall, so the roof comes from the height model, and platforms, stairs and floors from the BGT.

Buses, trams and trains are modelled in `src/props/transit.js` (colours after the real ones, no logos) and follow the timetable: `scripts/lines.mjs` makes `src/assets/lines.json` (workflow **City**, job `lines`). When the doors are open, F steps in; on board one can walk, sit, look from outside with V, and step out at a stop. The code for that is in `src/player/ride.js`.

The names above the shops are real: `scripts/shops.mjs` fetches them from OpenStreetMap (workflow **City**, job `shops`) and `scripts/city/shops.mjs` finds the front each belongs to. Logos are not copied; letters and colours are made up. Where the BAG knows a shop but OpenStreetMap has no name, the board stays empty.

The colours of walls are measured in open street photos on Mapillary, for the 8% of the buildings that they show well enough. It takes a few steps, all in the workflow **City**:

1. `scripts/streetviews.mjs` (job `streetviews`, needs the secret `MAPILLARY_TOKEN`) lists the photos; the job `city` lists the fronts of the buildings.
2. `scripts/walls/look.py` (job `walls`) tells wall, window, sky and tree apart in every photo that looks at a front.
3. `scripts/walls/place.py` (job `walls-cut`) finds out where a photo was really taken: GPS is a few metres off, but the line of the roofs against the sky fits at one spot only.
4. `scripts/walls/cut.py` (same job) cuts the fronts out, and puts them in the branch `walls`.
5. `python3 scripts/walls/agree.py <that branch> scripts/data/walls.json` works out the cast of every camera and keeps a colour when the photos of a building agree.

6. `scripts/walls/panes.py` (job `panes`) finds the windows and doors in the fronts, and `python3 scripts/walls/grid.py <branch walls> <branch panes> scripts/data/panes.json` makes a tidy layout of them, for some 580 fronts.

Buildings without a photo take after a measured one nearby from the same time (`scripts/city/walls.mjs`, `scripts/city/panes.mjs`). That is a guess, but one that fits the street.

## Trees, people and traffic

- **Trees** grow from a few rules per kind (`src/props/trees.js`); the twigs at their ends are photographed leaves, put together by `scripts/leaves.mjs`. The tree map of the municipality says which of eight kinds stands where (`scripts/data/trees.json.gz`).
- **People** are one body bent by the graphics card (`src/life/figure.js`), with angles from `src/life/pose.js`: walking, sitting, cycling. Hats, coats, bags and hair are switched on per person, so everybody together is two draw calls. They are not scans and not recordings of real movement.
- **Buses, trams and trains** follow `src/assets/lines.json`: routes and departures of one weekday from the GTFS file of OVapi, made by `scripts/lines.mjs`. Live positions would need a server of our own, because that source cannot be read from a browser.
- **Small things** in the street come from the BGT (`scripts/city/street.mjs`); parked cars, planters, strings of lights and marks on the cycleways are made up.

## Boats

`src/water/hull.js` lifts a boat at ten points of its hull, so it rolls, pitches and lists by itself; `BOATS` holds the numbers that make a canoe, a pedal boat and a sloop feel different. `src/water/boats.js` does the steering, knocks against quays and the boats of others.

## Water

Around the player lies a square of 32 by 32 m with live waves, in cells of 12.5 cm and steps of 1/60 s (`src/water/field.js`). `waterHeight(x, z, t)` gives the height anywhere; the picture, the swimmer, the sloops and the ducks all use it. Reflections are a second, half-size picture of the scene from below the water; a slow machine gives that up first. Phones reflect only the sky. The depth is a guess: `DEPTH` in `src/config.js`.

## Day, weather and sound

The clock runs on (`flow` in `src/render/sky.js`), the sun follows `src/render/solar.js`, and seven photographed skies are mixed by the height of the sun and the weather. `src/render/weather.js` holds the kinds of weather and can ask open-meteo.com what it is like in Utrecht now. Rain wets the streets, which dry slowly; in snow the canals are frozen and one can skate. The eight nearest street lamps shine on everything.

All sound is made by the browser in `src/audio.js`; there are no recordings. `src/world/sound.js` decides what one hears where.

## Menu, map, photo mode, finds

Esc opens the menu (`src/ui/menu.js`), in English or Dutch (`src/ui/lang.js`). The map (M) is `src/assets/map.webp`; `npm run map` draws it from the finished city and hides the thirty cats and thirty things in the canals. `node scripts/route.mjs` checks where one can sail.

## Speed

`src/render/quality.js` has three levels. The game starts high, measures itself in the first seconds and steps down when it must. F3 shows what a picture costs. `/?ride` takes a fixed ride of a minute and shows the result; `npm run ride` does a few pictures of it on each level and fails above a limit for draw calls and triangles. A workflow does that for every pull request. It has no graphics card, so its times mean nothing: measure those on a real machine.

## Adding a model or texture

1. Put the original in `assets/models/` (`.glb`, `.gltf`) or `assets/textures/` (`.png`, `.jpg`; name data maps `_normal`, `_rough`, `_ao`).
2. Credit it in `src/credits.json`: maker, address, licence, what was changed, and `"files": ["textures/brick.png"]`.
3. Run `npm run assets` and `npm run credits`, and commit the results. `npm test` fails if a file has no credit.
4. Use it with `loadModel('name')` or `loadTexture('name')` from `src/render/assets.js`.

## Scanned surfaces and skies

Brick, tiles, paving, grass and skies are photographs from Poly Haven and ambientCG, listed in `src/materials.json`. Their order there is the number the shaders use in `scan(number, ...)`. To change one: edit the list, credit it in `src/credits.json` and run `node scripts/materials.mjs`, which fetches everything and writes `src/assets/scans/`. Until the scans are in, the game shows every surface in its mean colour.

## Test views

Two dozen fixed spots, listed in `src/shots.json`, always look the same for the same code and map data. Open one with `/?shot=domplein`, or photograph them all with `npm run build && npm run shots` (needs Chrome). On every pull request a workflow puts them side by side with the previous version; the pictures live on the `test-views` branch.

## Data

- Ground, water, trees, lamp posts and bollards: BGT through PDOK, as it is today.
- Heights of streets, wharves and bridges: AHN, half a metre fine, through PDOK.
- Buildings: 3DBAG LoD 2.2. Build year and height choose the brick, windows and roof.
- Street names and addresses: PDOK Locatieserver.
- Roof colours: the aerial photo of Beeldmateriaal Nederland, through PDOK. Shops and cafes: the BAG says where; the names are invented.
- Kinds of trees: tree map of the municipality of Utrecht. Lines and times: GTFS of OVapi.
- Invented: gables, cornices, chimneys, dormers, awnings, rooms, cellar doors, railings, windows, doors, colours of shops, people, parked bikes and cars, tree shapes.

Who made what is in [CREDITS.md](CREDITS.md), and in the game under "All credits".
