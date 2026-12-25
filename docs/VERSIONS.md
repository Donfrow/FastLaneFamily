# Game versions

## Choosing a version

New local games and new network rooms default to the latest release, currently **V2.4**. Choose **V2.3**, **V2.2**, **V2.1** or **V2 (original)** under **Game version** before starting a local game or creating a room. Opening another New Game form selects the latest release again. Cancelling leaves the current game intact.

The creator's choice applies to the room, including the host, joining players, recovered seats and the TV. Refresh open browsers after updating the server so they load the current client. A game cannot switch interfaces midway through play.

Applications are available at the Employment Office across all releases. The grid used by V2.3 and V2.4 changes individual travel routes and their costs. **Classic V1** in Opening profile controls the match opening, independently of the interface choice.

## What changed in V2.4

Use **Jobs** to travel to the Employment Office. Every other job has an **Apply** button. The office checks openings and qualifications when you apply. Your current job has **Ask for Raise** instead. You can ask only in person at the Employment Office. Each request takes two hours, even if declined. As with applications, any time beyond the end of the week carries over. Weekly work and relaxation buttons now show a calendar and a label.

New V2.4 matches enable market wages independently of the opening profile and economy version. An offer uses the job's base hourly rate adjusted by the current market percentage, rounded to cents. Your starting job and every new hire lock in that day's rate. If today's offer is higher, a raise matches it from your next shift. A lower offer leaves your pay intact. Tips remain separate.

On TV, locations use the available space between status panels. Apartment actions sit beside the artwork and the club cover price sits below the stage. The room code is larger. Phone screens follow the TV text size. Content that fits on the controller but overflows on TV advances every six seconds. Switching apps keeps the last shared view on that TV during the same active turn. Ending the turn clears the view.

On mobile, Phone and Current Stats stay centered through rotation. Scroll inside the panel to keep the exit available.

## What changed in V2.3

On the V2.3 grid, a random street protest now blocks one of eight roads for a week. Businesses stay open and travel quotes include the detour. The chance of a protest is unchanged. A CBC workplace protest can still close a business. The Protest demo and guided seed 42 still use Corner Stop.

To try a detour, select **Fresh start**, leave the demo event clear and enter a **Town seed** below. Finish week one to see the closure in week two.

| Town seed | Blocked street |
| --- | --- |
| 5 | West entrance to Corner Stop |
| 200 | Employment Office to Lucky Strike Casino |
| 229 | Threads to CBC |
| 262 | Pawn Again to Hops and Scotch |
| 473 | Cinemeh to Trusty Dollars Bank |
| 525 | Bovine University to Techno Bros |
| 558 | West approach to Cracker Factory |
| 1303 | West approach to Bulkco |

Revision r6 fills the space below the player status bar when a location opens on portrait screens up to 720 CSS pixels wide. Phone remains available. Close the location to return to the same map and zoom level. Apartments and parks show the original artwork above a scrollable activity panel. The TV, landscape views and previous versions keep their existing layouts.

New V2.3 games use the r4 street grid. Main Street has three full-width streets with a north-south road on each side. Threads and CBC face the middle street. The cinema and bank face the bottom street. South End has two cross streets. The parks and dispensary have direct street access, and the depot sits on the industrial service road. A warehouse picket still closes its only approach.

The district maps, city overview and TV use the same 88 road segments. New V2.3 rooms store the grid choice at creation. Older rooms, including V2.3 lobbies and saved trips from before r4, retain the previous routes and maps. The previous build is tagged V2.3-r3 at 240eeea.

Walking speed is unchanged. Across all 561 unordered pairs of venues with open roads, total walking cost changed from 6,998 to 6,958 half-hour ticks. Individual routes range from three ticks shorter to two ticks longer. The comparison weights every pair equally.

Run `npm run map:generate` with Node 24 from the repository root to reproduce the seven terrain PNGs and both coordinate files. Road connections and costs live in `packages/game-core/grid.ts`. The district and city layouts live in `tools/compact-town.mjs` and `tools/grid-city.mjs`. The generator leaves earlier assets unchanged.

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

The server records `gameVersion` on the room. New requests that omit the field use the first entry in `packages/game-core/releases.ts` (currently `"2.4"`). Existing stored rooms without a field are read as `"2"`. The server includes the release in admission and full snapshots. Unchanged TV replies reuse the previous full snapshot. This field is independent of `economyVersion` and the database schema.

The **V2** Git tag points to the original deployed source at `9540739b4cc523e605410d2672284bf588a14b4f`. Selecting V2 in setup uses the original presentation in the shared client. To inspect or rebuild the exact original release separately, run `git worktree add --detach ../FastLaneFamily-V2 V2` and build from that worktree using `npm ci` and `npm run build`. Keep the current worktree and saved-room volume intact.

On the development machine, `backups/V2-9540739/` holds the original source archive, built client and SHA-256 manifest. These local backups exclude live rooms, certificates and deployment credentials. Back up room data separately before a server rollback.

Use `npm run check`, `npm run build`, `npm run test:core` and `npm run test:protocol`. For browser checks point `FASTLANE_LAN_URL` at a disposable local server with its own data directory and run `npm run test:releases`. Keep public services stopped.
