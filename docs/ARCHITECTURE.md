# Architecture

FastLaneFamily is the working name for V2. Local play runs one deterministic rules engine in the browser for one to six human seats on a shared device. Simultaneous play runs that engine on a network server and uses one dedicated host device plus one controller device per player. Three players use four devices. The host device drives the TV and occupies no player seat.

## Runtime and package boundaries

| Part | Proposed design |
|---|---|
| Rules and content | A TypeScript package owns serializable state, venue and item registries, legal commands, queries, projections, and clock and random-number interfaces. It has no browser or database dependencies. |
| Browser client | Vite with TypeScript, HTML controls, and layered VGA map artwork. The same view components consume an in-browser adapter for local play or a remote adapter for a room. The dedicated host view renders the public city map and compact room controls. |
| Room server | One Node process serves the browser build and same-origin HTTP and WebSocket endpoints. It owns authorization, room state, presence, travel deadlines, and commands. One writer per room serializes actions and timer commits. |
| Network storage | SQLite on a Docker named volume stores versioned room snapshots, credential verifiers and seat state, deadlines, RNG state, and command receipts. Commit state and receipt together before replying or broadcasting. Local play can remain in memory. |

Validate the stack with the first two-week browser slice. Give the host role only the public game projection and room-management commands. It has no player HUD, venue actions, or End Week command. Keep the city map visible from lobby through results. Show the join code, news, protests, readiness and host controls as compact map overlays while pawn movement continues. An optional clean TV output can open a read-only public view on a second screen driven by the same host device. The clean view uses a separate display credential and public-only endpoint even when the host panel is open in the same browser.

## Two-browser turn-based play

Turn-based network rooms use the same room writer, credential and recovery flows, and shared rules. The creator holds Seat 1 and the room management capability, and the second browser claims Seat 2 by code. Both seats must exist before starting. A dedicated host browser is unnecessary for this mode.

One server-authorized seat can act at a time. The first seat activates after the public briefing. Settlement activates the next seat immediately, without a shared-device Ready screen. The town advances after both seats finish. A waiting browser sees the public map and turn owner, and game commands from that seat are rejected. The original active-seat order and committed receipts survive reconnect and restart. A disconnected active seat holds its turn until it is recovered or the creator removes it.

## Simultaneous weekly turn

1. The host starts the game from the lobby and locks the roster. The server prepares the town once, including shared quotes, roads, vacancies, and public stories. The TV shows the briefing and protests on the city map. A brief shared briefing phase also works for quiet weeks. Player devices show the current phase.
2. The server applies private weekly starts once in stable seat order and opens the same week for all seats. Personal notices are visible on each controller. Each player travels, shops, works, or studies on their own device using their own in-game hours. The server stays authoritative even if the TV disconnects or a controller is backgrounded.
3. End Week settles that seat once and locks further actions for the week. Keep final-hour venue behavior and applicable zero-time actions until the exit or End Week path settles the seat. The TV shows who is playing, finished, or disconnected. Finished players can read their own recap while waiting.
4. When every remaining seat has settled, compare each remaining seat’s settled state using the same completed-week market snapshot. Simultaneous play records a joint win for everyone who meets their targets in that week. Sequential play records the winner at the end of their turn. After each victory the match pauses for the remaining players to choose whether to continue. Those who continue resume from the current turn order or move into the next week if everyone already settled.

Presence and game phase are independent. An unfinished disconnected seat holds the next week while others continue the current week. A seat that already settled counts toward rollover even if disconnected. The host can wait for recovery or remove the seat and continue with the remaining players.

### Host removes a player

- The host's map includes a roster with each player's name, seat number, connection and week status. A **Kick player** confirmation names the selected player and stays within the city map. The host can remove any seat in an ongoing game, including a connected, disconnected, or already finished player. The TV and remaining controllers receive the updated roster. The removed controller clears its private view and shows a short explanation.
- The server commits removal through the same room writer as moves, recovery and settlement. Bind the confirmation to the selected seat and displayed week. If the week has advanced or the match has ended, reject the stale confirmation and refresh the host view. A committed kick revokes the seat credential, lease and subscriptions, invalidates pending recovery requests, stops outstanding trip and action timers, and removes the pawn. Kick resets personal stats, settings and employment. Pending actions and quotes are canceled. Retain shared changes already committed that week and apply the normal vacancy and availability rules at the next weekly preparation. Rejoining stays blocked only if the host selects Yes. The host can lift that block later.
- Recheck the week once after removal. During a continuation pause, remove that seat’s pending choice. Otherwise continue the current week if any remaining player is still playing. If all remaining players have finished, evaluate victory or advance immediately. An approved replacement starts unemployed at the next eligible weekly opening.

Keep town draws independent of private seat draws so command arrival order does not select another player's random result. The first valid server commit claims a shared vacancy or Pawn Again listing. This favors faster connections when otherwise eligible players compete. Both valid job applicants spend the quoted time when they contest a vacancy, and only the successful buyer of a shared listing pays its price. Use entity versions on confirmations. Give actions a unique command ID, week and seat context, and relevant quote or entity versions. A retry returns the original receipt. Reject other stale requests without applying a new rule effect.

Server trips store their route revision, progress anchor and timing. The display interpolates movement and clusters pawns at shared venues. Reconnects, reduced motion, and hidden tabs do not change trip cost or progress. A timed-out redirect quote resumes the original trip on the server under the same cancellation rules. Require a player to resolve or dismiss a travel confirmation and finish or explicitly interrupt active travel before using End Week. Serialize timer and action commits against the current trip revision and week state. Recover outstanding deadlines on server restart and guard the rollover by week ID.

## Room admission and rejoin

| State | Behavior |
|---|---|
| Open lobby | The host creates a room and shares a randomly generated human-readable code. Anyone with the code can join an open seat and choose a display name and portrait. Capacity and roster lock are checked atomically. Unused lobbies expire. Once the game starts, its original code remains valid for the recoverable lifetime of that room. |
| Active or briefly interrupted | A server connection lease and grace interval distinguish a transient connection loss from a dropped player. An authenticated connection can recover the same seat during grace. Fence pre-restart connection epochs and put formerly connected seats into bounded recovery on startup. Preserve the status of seats already marked dropped. A live seat is reserved to its owner. |
| Dropped | Enter the same room code and explicitly select a dropped seat identified by display name and seat number, even if only one is available. If there are no dropped seats, show that no seats are available and deny entry. |
| Claim | A browser with valid seat proof can claim the selected seat when the proof matches. A different browser can ask the host to approve the explicitly selected seat after confirming the player in person. Pending approvals reveal only public seat information and bind to the specific claimant and seat. The server rechecks dropped status and atomically grants one claim, rotates the credential and connection lease, and invalidates older sockets. |
| Resume | Load a fresh authorized snapshot for that seat, with its current or settled week, location or trip, and pending notices. Revalidate old quotes and resume from committed state without replaying a weekly start, purchase, fare, or settlement. |
| Voluntary leave | Revoke the session and pause ongoing travel. The seat retains its job, remaining time, notices and gameplay choices. The same browser can reclaim it with the room code and a separate return credential. Another browser needs approval. |
| Removed by host | Kick clears progress. If rejoining is allowed, the cleared seat appears in the picker for host approval. Unblocking restores eligibility only. |

The room code identifies the lobby and recovery flow. Separate random credentials authorize hosts, displays, and player seats. Use same-origin secure cookies for browser credentials and persist their server-side verifiers so a returning host can resume after refresh or restart. Offer a private download of a single-use host recovery secret at creation and keep its value off the projected map. Keep credentials out of URLs, logs, and TV payloads. Validate WebSocket origin and session, check role and seat permissions on each command, validate message shape and bounds, escape player names, expire inactive lobbies, and rate-limit guesses and recovery requests while allowing a full lobby on one Wi-Fi network. Version projections and refresh the scoped snapshot if the client misses updates. [OWASP WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)

## What each screen receives

| Screen | Data and controls |
|---|---|
| Dedicated host and TV | Live city map with public routes, pawn markers, building occupancy, news, protests, road conditions, connection and readiness status, and match results. Only the authorized host browser can start or end the room, approve recovery, or kick a player. The TV feed stays read-only. The TV page can also show the End game control when the same browser holds the dedicated host session for that room. |
| Player controller | Public context and this seat's cash, in-game time, health, actions, route review, job results, inventory, purchases, private notices, and recap. Scope by authenticated seat on the server. |
| Local device | Public town plus the active seat's private view after Ready. Clear the departing seat's panels, focus, announcements and sounds at every handoff. |

Send each view from an explicit server projection. Leave private fields out of TV and other-seat responses, notifications, and sound events.

## One map window

Use the V1 VGA atlas, city and district art, venue hit targets, in-map clock and shortcuts as the visual reference. Drop the outer masthead, sidebar, standalone minimap, and tester chrome. Provide essential gameplay through the map's compact HUD, travel review, venue and phone views, with an in-map End Week control. Keep lobby, handoff, news, settings, prompts and recaps inside the same surface.

Support both orientations without locking the screen. Choose the layout using available width and height, including space lost to browser chrome, safe areas and the on-screen keyboard.

| Available space | Map and venue layout |
|---|---|
| Phone portrait or narrow tablet | Make this the primary handheld layout. Keep the camera centered on the player's district and use a scrollable bottom sheet inside the map for venue categories, catalog, preview and actions. Keep a usable strip of map, Close and End Week reachable. |
| Phone landscape with limited height | Use the extra width for a compact side panel inside the map. Keep the district visible alongside it and scroll the panel body independently. Keep confirmations and primary actions within reach even when the keyboard is open. |
| Roomy tablet or desktop | Use the V1-style centered venue window and its three columns when width and height can accommodate them. The TV uses a wide city overview. |

On rotation keep the current district, selected venue and item, open panels, scroll position where possible, and pending confirmations. Reflow existing controls without advancing a trip, resubmitting a command, or dismissing a confirmation. Preserve an obvious close X and exposed destination links. Support tap to select, explicit travel confirmations and zoom or recenter controls so pinch, hover, and physical keys are optional. Use generous touch targets, a visible focus order, reduced motion, and legible VGA text. Preserve receipt placement and action order, separate portrait layers and the phone return path. Verify Dollarish and a second themed shop against [the V1 shop interface requirements](../../FewstersInTheFastLane/SHOP-INTERFACE.md).

## Docker and network

Create a new Docker container with the exact name `FastLaneFamily`. Give it its own Compose project `fastlanefamily`, app service, network, and named data volume. Compose uses lowercase project names and supports the requested capitalization on the container. Choose an available network port. Before initial deployment, check for collisions on the exact container name, Compose project labels, network and volume names. Report conflicts without adopting or modifying existing resources. [Docker Compose project names](https://docs.docker.com/compose/how-tos/project-name/) · [Docker Compose container names](https://docs.docker.com/reference/compose-file/services/#container_name)

Publish one app port on the intended network interface and scope the Windows firewall rule to the private network. Give controllers the Docker machine's network address and the room code, optionally with a QR link. The machine running Docker can also drive the host display. Keep the launch on the local network without router port forwarding. Use HTTPS and WSS with a certificate trusted by participating devices for play. Test the published address from the host browser and separate controllers. Document certificate setup and Wi-Fi client isolation in the deployment handoff. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

## Ownership

| Owner | State and responsibilities |
|---|---|
| Match engine | Round, seat phases and identity, setup, winners, action rules, and settlement ordering. Local mode adds an active-seat pointer. One authoritative state and one commit path per match. |
| Shared town | Weekly price/quote snapshot, roads, vacancies with versions, venue inventory rotation, public stories, CBC case references, and Pawn Again listings. Prepare each round once. |
| Player | Name and portrait, targets, current home and location, cash and bank account, time, Health and Happiness, work/course records, possessions, leases, orders, settings scoped to that seat, private notices and recap. |
| Content registries | Stable venue, product, course, job, stock ticker, story, sound, portrait, and category IDs. Track dependencies as references. Derive import counts from the live V1 source. |
| VGA adapter | Public briefing, Ready gate, active-player view, route animation, layout, controls, profiles, settings, art, and audio. Camera, open categories, hover selection, and greeting animation are view state. |

Accessories and equipped items use stable physical copy IDs where condition or ownership can vary. A package order, listing, and pawn ticket have distinct IDs. Keep static product stats separate from owned condition and paid basis. A shared vacancy has a version that changes when filled or reopened. Store seat and job identifiers in pending applications and news events so transitions can revalidate the original target.

| Settings scope | Examples |
|---|---|
| Seat | Auto Eat, recurring order and category tips, current and saved Phone Travel choices, and better-job alerts |
| Match | Education study-time scale, Advanced food mode, and locked New Game targets and cash |
| Device presentation | Reduced motion, sound, greeting duration, action/stat detail visibility, camera defaults, and optional destination confirmation |
| Controller tab | Bovine's last tab and education tree, keyed by the current seat and network room |
| Debug | Read-only rule inputs for the active seat, behind the existing debug toggle and the same Ready gate |

## Turn and interaction contracts

- Model round preparation, public briefing, multiplayer handoff, private start, active play, final-time venue, settlement, and match over explicitly. Use a trip state during travel. Before Ready, allow the incoming seat label and public civic, road, market, and vacancy news including any player names intentionally published by that story. After Ready and private pages, the active view can read that seat's allowed state and current public snapshot. Synchronously scrub previous DOM contents, live regions, focus, open phone, pending purchases, previews, audio, and trip callbacks when the seat changes. Keep the recap for the finishing seat to access during their next active turn or from their own win screen. When visiting a staffed venue, a current-round worker who still holds the job there can replace the NPC portrait. Project only the eligible portrait, with the venue employee as fallback.
- Queries produce structured availability, quote, or reason and consume no random rolls, cash, hours, or inventory. Commands include a seat/turn identifier and the relevant entity, item, quote, vacancy, or listing identity. They validate the action against current state and commit cash, time, effects, ledger, and notices together. Reject stale confirmations and return the committed receipt for authorized retries of the same command. Render feedback from the committed result.
- Use integer cents with the current rule-specific rounding order. Use a time representation precise enough for fractional shifts, study scaling, and caffeine. Round trip quotes where the travel rules require it. Use shared `money()` on all dynamic currency. Use two decimals for static prices and `X/Y` for counters with totals.
- Route calculation uses graph edges and closure state. Engine-validated monotonic progress, an injected clock, and trip ID plus route revision drive redirects independently of render frames. Trip finish or interruption commits elapsed travel and fare once. A paid chauffeur fallback always requires confirmation. **Confirm Travel Destination** adds a review to ordinary trips that can reach the destination. The in-map travel shortcuts bypass that optional review. Redirects validate and update the route in one commit, preserving elapsed progress and one base fare. Previously held redirect reviews can still be resolved or expire. Ignore callbacks for prior routes.
- Inject deterministic random inputs into match transitions and use stable recorded outcomes for playback and QA. Keep cosmetic randomness separate. Force named gameplay outcomes in V1/V2 comparisons where draw counts differ. Previews, rerenders, and settings changes never reroll them. Separate one-time round preparation from one-time private start so players in later seats face the same town conditions and retain their own funds and schedules.
- Keep a versioned serializable fixture format for tests and snapshots. No legacy save import is required for parity. Currency, hours, gear, vacancies, and ledger entries remain inspectable without exposing other seats' private data in production views.

## Import and integration

Extract a baseline manifest containing source file and captured revision/checksum, stable ID, venue, price and effect fields, dependent IDs, runtime asset path, and verification status. Include new and untracked baseline assets referenced by the live VGA. Capture full catalogs and all reachable rotating stock, job prerequisites and transfer links, course graphs, shared event tables, art and audio. Check referential integrity, duplicates and filename case. Match by ID even when display names differ. Source-backed QA compares observable outcomes from the same seeded or forced scenario in both versions.

Link the venue adapter to [SHOP-INTERFACE.md](../../FewstersInTheFastLane/SHOP-INTERFACE.md) for its shared shell, layered portrait, product preview, venue-specific controls, and behavior at the end of time. Reuse the reference assets where appropriate. Keep all portraits free of name tags, including blank badge shapes. Keep original writing and venue-specific behavior attached to content IDs and committed results.
