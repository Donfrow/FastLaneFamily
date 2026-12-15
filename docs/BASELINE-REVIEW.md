# Baseline review

Reviewed the working-tree VGA edition on December 2, 2026. Use the active HTML and its loaded files to verify behavior. The older [game design](../../FewstersInTheFastLane/GAME-DESIGN.md), [prototype notes](../../FewstersInTheFastLane/PROTOTYPE-FUNCTIONS.md), and [menus](../../FewstersInTheFastLane/menus-and-items.md) remain useful for context and finding source areas.

## Findings that affect implementation

| Area | Finding and handoff |
|---|---|
| Entry points | `fewsters-in-the-fast-lane-vga.html` is the game reference. `fewsters-in-the-fast-lane-vga-tester.html` redirects into the Web Tester VGA view. The legacy map, map proposal, and Claude VGA page serve as historical or visual references. |
| Capture | The review includes working-tree modifications and untracked content such as Pawn Again and newer district art. Capture and checksum the exact active files and assets before porting. |
| Town | Live town data has 34 venues. Box Factory, Cracker Factory, and Hernia’s Lumber have active job ladders, workplace art, greetings, and cross-employer experience links. Pawn Again is wired in. |
| Housing | First rent shortfall sets a six-week deadline. Current-lease arrears must clear to avoid eviction at the deadline, subject to an eligible scheduled move. Prepayment moves the next due date by four weeks. Carry the live rules into V2. |
| Food and gear | Park residents keep two perishable slots with no appliance power. Repair precedes spoilage, which precedes a Puber Eats renewal. Caffeine uses a multi-study sequence with cup and weekly tolerance effects. Carry the live rules into V2. |
| Delivery and events | Prime theft and damage are disjoint outcomes for a Slum appliance. Warehouse shutdown odds apply per eligible round. Manual food checkout charges immediately, and the first weekly charge prepays the next player week. Later installments use the current price and tip at start. |
| Match privacy | V1 conditionally shows the public briefing and can go directly to private start pages. V2 requires a neutral Ready gate before every multiplayer seat's private data. |
| Paid travel | V1's forced fare review covers a paid chauffeur fallback, while ordinary paid rideshare can depend on the trip-review setting. V2 confirms paid rideshare and fare-changing redirects explicitly. Treat these and the Ready gate as intentional differences when recording parity. |
| Persistence | No live game save/resume API was found. V2 starts in memory with serializable QA fixtures. |

## Evidence and release gates

| Check | Result |
|---|---|
| Current VGA HTML and JS | Compiled 37 external scripts plus its inline script. The 136 distinct directly referenced relative resources checked by the Project Manager exist. |
| Art path sweep | 175 catalog, movie-poster, and costume PNG paths checked. This confirms paths for the evaluated set. |
| Executed Puber Eats source fixture | Passed manual checkout, first installment with locked price and no duplicate charge, later current-price/current-tip renewal, and insufficient-cash skip with no time spent. The run used the live rule script with runtime stubs. |
| Browser playthrough | Pending. The programmatic browser launch was blocked and Computer Use had no available supported browser session. No UI playthrough, screenshot comparison, or dynamic map verification was completed. |
| Source snapshot and evidence register | Stage 0 owns the checksummed copy, full content/asset manifest, and browser smoke. Track V1 static evidence, V1 observed or expected fixture result, V2 outcome, and owner/status separately. |

## Team decision

Iteration 1 was approved for implementation planning at **88/100**, the floor of 531 divided by six.

| Criterion | Score | Evidence and remaining work |
|---|---:|---|
| Board readability | 88 | Ready identifies the incoming player, and venue checks cover shared layout and specialized controls. Desktop and narrow-width behavior needs browser verification. |
| Writing | 84 | Stable IDs connect existing greetings, stories, job descriptions, and results to their game state. The full copy inventory and in-context review belong to implementation. |
| Programming | 87 | Source checks and the delivery fixture support the staged build. Browser integration, stale input, and duplicate commits need live tests. |
| Architecture | 93 | The plan defines state ownership, turn boundaries, privacy, and rule ordering. Redirect timing and final-hour transitions require careful integration. |
| Statistics | 91 | Numeric fixtures cover storage, diet, delivery, work history, and wagers. Event precedence and contention need focused runtime checks. |
| Ideas | 88 | The plan preserves tradeoffs across work, study, housing, and spending. The additional Ready and fare prompts may affect pacing. |

The Decision Agent approved the phased rebuild, limited differences from V1, and specific acceptance cases. The main costs are the full venue verification effort and the pending content and asset freeze. [Implementation and QA](IMPLEMENTATION-AND-QA.md) assigns that work and names each stage's exit check.

## Browser and simultaneous play decision

Iteration 1 of the expanded plan was approved for planning at **88/100**, the floor of 528 divided by six. The shared rules engine runs in the browser for local play and on the LAN server for simultaneous play. [Architecture](ARCHITECTURE.md) and [Implementation and QA](IMPLEMENTATION-AND-QA.md) supersede the original local-only scope.

| Criterion | Score | Evidence and remaining work |
|---|---:|---|
| Board readability | 88 | A map-only surface, clustered pawns and layered portraits preserve the VGA style. Phone and TV readability still need device tests. |
| Writing | 84 | V1 venue writing carries forward and public versus private events have defined destinations. Rejoin and contested-claim messages still need drafting. |
| Programming | 86 | Serialized commits, stored receipts and persisted trip deadlines cover the main failure paths. Docker, LAN, TLS and device recovery still need runtime verification. |
| Architecture | 94 | One core, two adapters, explicit weekly barriers, separate roles and selected-seat recovery establish state ownership. |
| Statistics | 88 | Separate town and player random draws, fixed weekly quotes and common victory evaluation support parity. Exclusive claims can favor lower latency. |
| Ideas | 88 | Players make individual choices while sharing the city map. Joint wins avoid a finish-speed incentive. A missing unfinished player can delay the week. |

The proposed build starts with a source freeze and two-week playable slices, first locally and then across a TV and two player devices. The prior V1 browser playthrough remains pending. Docker Compose was found on the host, and the engine named pipe denied access from the planning session. No LAN session was run.

### Revision 2

The team approved the host removal and mobile orientation changes for planning at **90/100**, the floor of 542 divided by six.

| Criterion | Score | Evidence and remaining work |
|---|---:|---|
| Board readability | 93 | Portrait and short landscape have distinct map-contained layouts. Physical fit and TV readability still need testing. |
| Writing | 86 | Kick confirmation identifies the seat, and the removed player receives an explanation. Final copy remains with the Writer. |
| Programming | 88 | Kick, reconnect, settlement, and timer races have acceptance checks. The actual LAN, restart, and rotation paths still need device tests. |
| Architecture | 95 | Host permissions are independent of player seats. Durable removal updates the weekly barrier and excludes the seat from recovery and victory. |
| Statistics | 89 | Committed shared outcomes stay intact. QA still needs a fixture for the following week's vacancies and availability. |
| Ideas | 91 | The host can unblock a week, and handheld players can use either orientation. Removing a finished seat before results are published can change who wins. |

### Revision 3

The team approved the dedicated host and isolated Docker deployment for planning at **91/100**, the floor of 551 divided by six.

| Criterion | Score | Evidence and remaining work |
|---|---:|---|
| Board readability | 94 | A persistent host City Map keeps pawns and public events visible during room management. TV readability still needs testing. |
| Writing | 87 | Join, briefing, waiting, approval and kick messages have a place on the public map or private controller. Final copy remains with the Writer. |
| Programming | 90 | Role-specific connections and deployment isolation have acceptance checks. Docker LAN, TLS and reconnect still need runtime verification. |
| Architecture | 96 | The dedicated host has public map and management access with no player seat. Player credentials and weekly settlement remain seat-scoped. |
| Statistics | 91 | The host stays out of capacity, settlement and victory. Shared claim latency remains a tradeoff. |
| Ideas | 93 | Three players use four devices, allowing the TV map to stay visible during play and host moderation. |

Docker Compose accepted a sample configuration with project `fastlanefamily`, container `FastLaneFamily`, and a project-scoped data volume. That check parsed configuration only. The updated integration gate is two weeks on one TV-connected host and three player devices using the newly created deployment.
