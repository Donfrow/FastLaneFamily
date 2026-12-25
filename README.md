# FastLaneFamily V2.4

**New games default to the latest release, currently V2.4.** New games use connected cross streets across all six districts. Existing rooms keep their original routes. In portrait, maps start in **Fit**. Pinch to zoom, drag to explore and tap **Fit** to see the entire map again. **Names** brings storefront labels into view. **City Map** shows the whole town. Under **Game version**, select **V2.3**, **V2.2**, **V2.1** or **V2 (original)** during setup to switch releases. For network games the creator chooses once for everyone. Existing rooms keep their version. See [game versions and rollback](docs/VERSIONS.md).

FastLaneFamily is the browser edition of Fewsters in the Fast Lane. Play with one to six players on a shared screen, take turns on two separate browsers, or play simultaneously over the network. Simultaneous play uses one device per player and a dedicated nonplaying host who can drive the TV, so three players use four devices. The host keeps the live city map visible and can remove a connected or disconnected player so the others can advance. The network server runs in the `FastLaneFamily` Docker container. The weekly life-sim game stays inside the VGA map, with portrait and landscape layouts for phones.

## Read in this order

1. [Gameplay](docs/GAMEPLAY.md) covers the match, turn lifecycle, map, and venues.
2. [Systems and items](docs/SYSTEMS-AND-ITEMS.md) covers what purchases, possessions, jobs, services, and events do to each other.
3. [Architecture](docs/ARCHITECTURE.md) defines the proposed V2 state, commands, boundaries, and content import.
4. [Implementation and QA](docs/IMPLEMENTATION-AND-QA.md) assigns work and specifies playable acceptance scenarios.
5. [Baseline review](docs/BASELINE-REVIEW.md) records evidence, gaps, and the team decision.

## Project layout

| Path | Purpose |
|---|---|
| `docs/` | V2 game design, architecture, and verification plans |
| `apps/web/` | Browser UI for local play, the host city map, and player controllers |
| `apps/server/` | Network rooms, player sessions, and network persistence |
| `packages/game-core/` | Shared rules, game state, and content registries |
| `assets/graphics/` and `assets/audio/` | Artwork and sounds approved for the V2 browser build |
| `deploy/docker/` | Dockerfile and Compose configuration for FastLaneFamily |
| `tests/fixtures/` and `tests/e2e/` | Repeatable parity scenarios and browser tests |
| `reference/v1/` | Frozen V1 snapshot for parity checks |

## Source of truth

Use the current working tree reviewed on December 2, 2026. Before implementation, freeze a copy of the live entry point, scripts, data, and referenced assets in `reference/v1/`, including working-tree additions. Preserve the source layout inside the snapshot so the entry point can run. Use [the live VGA entry point](../FewstersInTheFastLane/fewsters-in-the-fast-lane-vga.html) as the parity reference. The web tester, legacy map, and alternate VGA art page are comparison tools. Use [AGENTS.md](../FewstersInTheFastLane/AGENTS.md) for mandatory rules and [SHOP-INTERFACE.md](../FewstersInTheFastLane/SHOP-INTERFACE.md) for venue UI and art acceptance. Where general prose contradicts the live code, record the discrepancy, pin a fixture, and follow the explicit project instructions or verified live behavior.

The browser supports shared-device, two-browser turn-based, and dedicated-host simultaneous play. Network rooms persist current play for reconnect and server restart. The implementation evidence records the systems ported from V1 and the remaining physical-device and parity checks. General save management and AI opponents are separate work. [Build and verification](docs/MILESTONE-EVIDENCE.md)

## Run the local browser build

With Node 24 available, install the locked dependencies with `npm ci` and start the browser entry with
`npm run dev`. Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/) on the
shared device. Use `npm run build` to create the production browser files and
`npm run preview` to serve them locally.

Start at Poutine Palace for a restaurant meal and a paid shift. Choose **Rideshare** under **Phone → Travel** when available to pay for a faster trip. With multiple players on one screen, pass the device at the **Ready** screen after each week. The **Phone** lists your progress toward the four victory targets. The setup screen lets each player choose those targets and the match creator set the home, starting funds, transport profile and town seed.

Choose **Classic V1** for an unemployed opening with the Basic phone and a private **Start Week** acknowledgment from Week 2. **Guided start** opens with a Poutine Palace job and introductory rideshare. Setup also lets you select a demo road event and CBC hiring penalty. In phone **Game Settings**, enter `show*times` in **Search settings** to find the action time preference. Settings also control motion, sound, greetings, the opening map, and **Confirm Travel Destination** for your device.

Starting in Week 2, **What You Did This Weekend** shows your story and what it cost. Reopen a previous week's spending under **Phone → Previous Week Recap**.

**Hours Lost** explains deductions from your weekly time allowance. **Rent Is Due** shows the current lease charge and any overdue rent on that lease. Rent is collected at the end of the stated week.

**Employment** reports application decisions, watched openings, and attendance updates at the start of a turn. **Chauffeur Unavailable** explains a missed renewal and the automatic travel fallback.

Lottery packs bought this week draw at the start of your next turn. A prize gets a private reveal and appears in the recap for the week it was paid. The reveal shows the payout and pack cost separately.

**Phone → Previous Week Recap** shows what you earned, how long you worked, where the week ended, and the meal target, health, storage and rent figures from settlement.
It also itemizes food and other purchases, tuition and study progress, deliveries and refunds, work injuries, and other private weekly costs or credits.

Select a building on the map to travel in your current mode. Enable **Confirm Travel Destination** to review ordinary arrival trips first. A paid fallback after losing chauffeur service always asks for confirmation. On a small screen, use **Map view** to zoom into a district. District road signs switch the map view without moving your player or spending time.
The VGA map icons go directly to your workplace, the nearest reachable fast-food venue, home, and Bovine University. The phone icon opens your phone and the folded-map icon returns to the City Map.

In **Phone → Travel**, select a mode from the list. **Always use this method.** saves the choice for the next personal week. Turn it off to use a new mode for the current week only. Selecting an available Chauffeur hires weekly service for the displayed price, with one charge per week.

For food and home play, enable **Advanced food mode** during setup to save a Poutine Palace meal for later. Buy groceries or a fridge at Wallymart, or shop for kitchen appliances at Discount Dave’s. At your apartment, open **My Belongings** to check storage, eat or discard a meal, or inspect installed appliances. Set **Auto Eat** in phone settings. Cans are limited to four pantry spaces. Excess cold food spoils at the start of your next turn.

Rent is collected at the end of Week 4 and every four weeks after that. At your own apartment, you can **Pay rent in advance**. Visit the other apartment to review its terms and **Rent Unit**. Open **Phone → Housing** to see rent due, arrears, and any eviction deadline or scheduled move.

Visit **Bovine University** to study and unlock courses. Apply for jobs at the **Employment Office**. An application takes two hours whether you get the job or receive a refusal. At **Trusty Dollars**, you can save, trade shares or borrow. At **Pawn Again**, you can buy used appliances, sell your own or leave one as collateral until the ticket expires.

Bovine opens on **Technology** for each player’s first visit. It remembers the track and **Show education tree** choice for that seat when they return.

In one-screen play, change **Education study time** under **Phone → Game Settings**. The new rate applies to future study for every player. Completed course levels and paid tuition carry forward. Choose the rate during room setup for network play.

For a job with education requirements, select **Plan at Bovine University** at the Employment Office, at a working computer, or on a Fewster Smart with service. At Bovine, **Career Plan** lists remaining prerequisites, suggested courses, tuition, estimated study time, and experience requirements. The Employment Office also offers **My Education**, a job-level filter, and employer search. In employer search, `*` matches any number of characters and `?` matches one character.

Buy a **Fewster Smart** at Best Buyish for Puber Eats and phone job applications. Order gear through Sherwood Prime from a service phone or a powered home computer. Library computers provide online brokerage, rent payments and job applications. Visit the **CBC Press Desk** to file a lead, request a correction, or share a hardship story.

At home, open **My Belongings → Phones** to activate an eligible spare. A new spare inherits the current service plan and starts its battery life when activated. Activating the spare replaces the handset in use.

At your workplace, **Work for week** uses your remaining hours in ordinary shifts. The venue stays open at zero hours so you can still buy a meal or use other actions that cost no time. At home, select the working computer on your desk to open job search, Sherwood Prime, payments, and savings, loans and stocks.

At a park or your own apartment, **Relax** uses up to eight hours and **Relax for the rest of the week** uses your remaining time. West End Park carries a mugging risk. On a service phone, turn on **Better job alerts** to see up to three qualified openings that pay more than your current job.

Run `npm run check` and `npm run test:core` for the rules checks. With the web
server running, use `npm run test:local` for the two-week browser regression.
Use `npm run test:reference` to serve and test the frozen V1 VGA entry.

## Play on the network

On your local network, open [the FastLaneFamily network game](https://192.168.4.219:17442/network).
On the device connected to the TV, choose **Play at the same time** and create the room.
Each player opens the same address on a separate device, enters the code shown
on the host map, then chooses **Find room** and **Join room**. Start from the host
map once the roster is ready. A disconnected player can use the same code and
select their seat once it is listed as dropped.

Choose **Enable TV display** from the dedicated host controls. If the window doesn't open automatically, select **Open TV display**. Move that browser window to the TV. To stop a running game, choose **End game** in either host window and confirm **End game for everyone**. A display opened with only the TV credential has no end-game control.

**Travel Cam** keeps the active player’s portrait above their stats on the left of a wide Turn TV display or host screen. Play on one screen uses the same layout in landscape desktop browsers with a mouse or trackpad and at least 1200 × 640 pixels of space. The portrait changes to the travel animation in place, then returns on arrival or when a trip is interrupted. Phones and smaller windows keep the travel panel. Shared displays use a separate strip when several players can travel at once or the portrait won’t fit.

The travel label identifies the ride. Rideshare uses a red car with chrome trim and Chauffeur uses a black car with gold trim. The traveler wears their active everyday clothes, a barrel on foot or a patched potato sack on a ride if their clothes have worn out. Club costumes stay out of the travel scenes. Walkers swing their arms and their heads and shoulders rise slightly with each step. Reduced motion keeps the scene still. [Preview the travel scenes](docs/travel-cam.png) or [watch Mason and Cali walk](docs/travel-walk.png).

Open **Phone → Leave Game** and confirm to leave. On a shared screen this closes the local match for everyone. In a network room your seat keeps its job, balance, belongings, remaining time and gameplay settings. Your turn waits for a return, takeover or host Kick. Rejoin using the room code in the same browser. A host-approved replacement on another device also continues where you left off. Sound, motion and display preferences stay on each device.

The host can choose **Yes** or **No** under **Prevent player from rejoining?** when kicking a player. Choose **Allow [name] to rejoin** in the player controls to undo a block. Kick clears the seat's progress and frees its job, even if you allow rejoining. Players can request an available seat with the room code. A cleared seat starts fresh next week if play is underway.

When a player requests permission to rejoin, the host can select **Approve Seat** in the TV display’s **Rejoin requests** panel. Use **Exit TV display** to return to the full host controls.

Participating devices need to trust the generated public CA certificate.
Follow the [Docker setup and certificate instructions](deploy/docker/README.md)
to start or restart the isolated deployment. The [milestone evidence](docs/MILESTONE-EVIDENCE.md),
the [software milestone ledger](docs/WAVE-F-SOFTWARE-MILESTONES.md), and the [frozen VGA parity closeout](docs/V1-PARITY-CLOSEOUT.md)
track verified scenarios and remaining physical checks.

### Two-browser turn-based play

Open the [game](https://192.168.4.219:17442/) in two separate browsers or browser profiles. In the first, choose **Take turns on two browsers**, enter your name and portrait, and create the room. In the second, choose **Join with a room code**, enter the code, and select **Find room**. The creator chooses **Start game** once both seats are filled.

Seat 1 starts. **End Week** settles the active player's turn and gives control to the other browser. After both players finish, the town advances to the next week and Seat 1 starts again. The waiting browser shows the map and whose turn it is. The creator also handles recovery and moderation from their own browser.
