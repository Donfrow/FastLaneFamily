# FastLaneFamily V2 venue and accessibility parity

This wave follows the [map and venue release](WAVE-I-SOFTWARE-MILESTONES.md). The [frozen VGA build](../reference/v1/fewsters-in-the-fast-lane-vga.html) and [UI audit](UI-DESIGN-PARITY.md) supply the comparison. The bounded work scored **93/100**, with separate checks for the visible control, the authoritative transaction, and which seat can see the result.

**20 software milestones passed.**

| ID | Verified outcome |
| --- | --- |
| J001 | Riverside and West End use their frozen scenery, with location-appropriate risk text and park actions at the lower left. |
| J002 | The park keeps the garbage preview above the right-side result and supports dismissal from its own button or the scenery. |
| J003 | An evicted West End resident sees the campsite and its own unpowered belongings, with the neutral inventory still available. |
| J004 | A visitor sees the apartment exterior and their own rental terms. A resident sees the furnished interior and their own belongings. |
| J005 | Rent Unit commits from the visible terms. The current quote produces exactly one payment and retains the scheduled move and signed rent. |
| J006 | Club visitors see the stage before paying. Cover, eligible work and Relax are in the activity rail. |
| J007 | Club cover commits directly, spends the stated cash, and unlocks Relax for that visit. |
| J008 | Club Relax commits directly for the stated price and time and preserves the private result. |
| J009 | The employed club worker can take a normal or last partial shift directly. Published tips and fatigue rules still reconcile with the private receipt. |
| J010 | Pawn and Sell use the right-side inline confirmation. Cancel restores the original item's focus without a debit. Repair remains a separate review. |
| J011 | Employment venue visitors receive Office guidance. Held industrial and Techno roles have a wage and shift inspector with no on-site application path. |
| J012 | A previously saved occupant can reopen the closed Warehouse scenery with no staff, greeting or shift. The closure still blocks new travel and stale Picker work. |
| J013 | CBC sells tips and hardship or rival stories from the Press Desk. Inspecting a card or choosing a rival has no cost. |
| J014 | A seeded confirmed CBC report settles a real dismissal at the week boundary. Only the affected seat can reveal the exact private recovery period. |
| J015 | Physical coffee displays the actual next-cup study effect, including tolerance changes and an exhausted allowance. |
| J016 | Puber Eats uses the same private caffeine preview. Buying a coffee updates the own-seat quote, while inspecting or storing it does not credit consumption. |
| J017 | Closing Puber Eats, Prime or Job Applications restores focus to the launcher that opened it. The home desk program also returns keyboard focus to the physical computer. |
| J018 | Optional Office opening information can be revealed without changing actual eligibility, application time or Apply restrictions. |
| J019 | Casino Buffet exposes the actual private Happiness gain only when Show Comprehensive Info is enabled. |
| J020 | End Week now provides a minimum 40 CSS px click target and keeps the existing touch, map and private handoff behavior. |

## Release evidence

- TypeScript, the production build and all 241 game-rule and LAN protocol fixtures passed. The workspace bundle matched the exact staging artifact across all 427 files.
- The compiled release passed normal entry play in one-screen, two-browser alternating play and simultaneous LAN with a dedicated host and three controllers. It kept host and TV public. The preceding 12-case mode sweep included the two valid Office applicants, each of whom spent the quoted two hours. Only one was hired.
- The final artifact passed the 34-venue layout sweep, the 15-week LAN rent and eviction journey, the dynamic paid and comped Casino buffet case, and the Chrome accessibility-tree and home-computer checks. Independent QA passed 13 venue, caffeine, Pawn and nested Prime checks and eight map, accessibility, Office and Casino checks across the staged builds. The 40 px End Week target and 35 map and viewport combinations passed.
- The existing `fastlanefamily` Compose app was updated after the live database reported zero active players. The network, data volume and unrelated Docker inventory were preserved. The [published game](https://192.168.4.219:17442/) is healthy on image `sha256:ef2f1959281f8785db6c04aecda36f993a8e66798b3125dae011b57205264c74`. All 426 served assets and 32 runtime files matched the workspace by SHA-256. The CA-trusted HTTPS, approved entry routes, Linux path handling, and MP3 seeking checks passed. Both published one-screen Chrome smoke tests passed, covering the parks and Club.

Physical LAN checks C013–C017 need the equipment described in the [physical runbook](../tests/e2e/physical-lan-checks.md). This release's browser evidence uses disposable data. The saved Warehouse case deliberately returns a previously settled seat to its old persisted location to exercise reopening. The CBC recovery case seeds the confirmed follow-up and lets the real authority resolve dismissal and recovery at End Week.
