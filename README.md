# Utrecht on foot

Walk or cycle through the real streets of Utrecht. One page, no build step.

## Run
- `node serve.mjs`, then open http://localhost:8080 (Node 18+), or
- drop this folder on Netlify (`netlify.toml` is included), or
- open `index.html` directly; if 3DBAG refuses browser calls from your address, building heights are estimated.

## How it works
- The city is loaded in 200 m tiles (Dutch RD grid) around the player, in three web workers inside `index.html`.
- Ground, water, trees, lamp posts and bollards: BGT, `api.pdok.nl/lv/bgt/ogc/v1`, today's situation via `datetime`.
- Buildings: 3DBAG LoD 2.2, `api.3dbag.nl/latest/features`. Build year and height choose the brick, windows and roof.
- Address search and street names: PDOK Locatieserver.
- Invented: windows, doors, shops, people, parked bikes, tree shapes.

## Known limits
- Streets are flat; the lower wharves along the Oudegracht are not modelled. Water sits 2.8 m below the street everywhere.
- Passages through or under buildings are closed.

## Credits
3DBAG by tudelft3d and 3DGI, CC BY 4.0. BGT: Kadaster via PDOK, CC0. three.js and earcut.
Keep the credit line on the start screen when you publish.
