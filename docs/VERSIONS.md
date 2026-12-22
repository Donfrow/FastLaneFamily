# Game versions

## Choosing a version

New local games and new network rooms default to **V2.3**. Choose **V2.2**, **V2.1** or **V2 (original)** under **Game version** before starting a local game or creating a room. Opening another New Game form defaults to V2.3 again. Cancelling leaves the current game intact.

The creator's choice applies to the room, including the host, joining players, recovered seats and the TV. Refresh open browsers after updating the server so they load the current client. A game cannot switch interfaces midway through play.

All four versions share prices, road connections, time costs and turn rules. **Classic V1** in Opening profile controls the match opening, independently of the interface choice.

## What changed in V2.3

Each of the six districts uses a new street layout and larger original building sprites. Main Street follows a two-way U from Threads past the cinema and bank to CBC. South End follows the same layout from the market past the jobs office and casino to Bare Necessities. West End moves the pawn shop and liquor store onto the middle street. The library and coffee shop share the middle row on campus. Retail Park and Industrial put Bulkco and the cracker factory in the middle.

The city overview keeps the original positions of all 34 venues. District views keep the original connections and travel costs. All eight stops on the two U-shaped streets sit directly outside their storefronts. Other districts retain paths to parks, the dispensary and the loading depot. Movement, route previews, closure markers and the TV use the room's map. Existing games retain their version.

Run `npm run map:generate` with Node 24 from the repository root to reproduce the six terrain PNGs and district coordinates. The layout lives in `tools/compact-town.mjs`. The terrain generator uses original scenery, a shared 256-color palette and the same road segments used by the player markers. It leaves the earlier assets unchanged.

The tag `V2.2-backup` at `b95ea9f` captures the latest V2.2 source before this redesign, including the hourly clock and full-height terrain. The original `V2.2` release tag still points to `068d99f`. On this machine, `backups/V2.2-b95ea9f/` contains source.zip, dist.zip and SHA256.txt. These archives exclude live room data and private deployment credentials.

## What changed in V2.2

Portrait phone maps up to 720 CSS pixels wide open in **Fit** so the entire district is visible. Each district uses its own terrain from edge to edge. The clock shows whole hours remaining, then **<1h** until time runs out. Travel calculations still use minutes. Pinch to zoom and drag to pan. Tap **Fit** to restore the full view or **Recenter** to return to your location. Opening a building swaps Recenter for Phone in the same space. Closing it restores Recenter without resizing the map. **Names** displays short storefront signs and zooms in when needed. **Hide actions** expands the available map area. End Week stays accessible.

A gold outline marks your location. A house marks home and a briefcase marks work. Select a destination in the finder to preview the road when the current map contains the route. For trips between districts, use **City Map**. The city opens at full extent and includes six district buttons when the screen has enough space. Those buttons stay visible when you zoom. Within a district, road signs follow the visible edges as you pan. Tap a sign to switch districts without moving your player. Travel still requires confirmation.

The camera follows moving players while motion is enabled. Zoom and names are remembered per player and district in the current page session. Reloading resets them. Camera positions and gestures stay on the device. The TV keeps its independent V2.1 display options. The same artwork, road coordinates and game state are used throughout.

The original V2.1 source is tagged `V2.1` at `77fe98c`. For a separate checkout use `git worktree add --detach ../FastLaneFamily-V2.1 V2.1`.

## What changed in V2.1

- **Map and keyboard** — Select compact map districts with **Map view**. District labels no longer intercept phone taps on buildings. The topmost picker handles keyboard focus.
- **Phones** — The compact display shows remaining time in the player bar. Portrait places frequent actions below the map, with two rows of named shortcuts on taller phones and a compact icon strip on shorter screens. Shops leave a strip of the map exposed. In landscape, **Hide actions** folds the action panel and **Actions** reopens it. End Week remains available.
- **TV** — Open **TV controls** on the dedicated display. Choose Standard, Large or Extra Large. Movement and arrival highlights, compact inactive entries and reduced motion are optional. A diamond marks the shared location of grouped players. Turn-based TV games can follow the active player and show their district automatically. Simultaneous games keep the city overview. Display preferences apply to the current display session.

Planning, repeat actions, tutorials and balance changes are outside this release. See the [phase 4 and 5 proposals](FUTURE-PLAY.md).

## Compatibility and restoration

The server records `gameVersion` on the room. New requests that omit the field use `"2.3"`. Existing stored rooms without a field are read as `"2"`. The server includes the release in admission and full snapshots. Unchanged TV replies reuse the previous full snapshot. This field is independent of `economyVersion` and the database schema.

The **V2** Git tag points to the original deployed source at `9540739b4cc523e605410d2672284bf588a14b4f`. Selecting V2 in setup uses the original presentation in the shared client. To inspect or rebuild the exact original release separately, run `git worktree add --detach ../FastLaneFamily-V2 V2` and build from that worktree using `npm ci` and `npm run build`. Keep the current worktree and saved-room volume intact.

On the development machine, `backups/V2-9540739/` holds the original source archive, built client and SHA-256 manifest. These local backups exclude live rooms, certificates and deployment credentials. Back up room data separately before a server rollback.

Use `npm run check`, `npm run build`, `npm run test:core` and `npm run test:protocol`. For browser checks point `FASTLANE_LAN_URL` at a disposable local server with its own data directory and run `npm run test:releases`. Keep public services stopped.
