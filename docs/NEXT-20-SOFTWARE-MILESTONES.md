# FastLaneFamily V2 next 20 software milestones

This queue follows the [previous 50 milestones](NEXT-50-BUILD-MILESTONES.md), where 45 software checks passed and five device checks remain open. It applies the approved [gameplay](GAMEPLAY.md), [architecture](ARCHITECTURE.md), [systems](SYSTEMS-AND-ITEMS.md), [QA plan](IMPLEMENTATION-AND-QA.md), and [frozen VGA venue standard](../reference/v1/SHOP-INTERFACE.md). The existing one-screen, two-browser alternating, and dedicated-host simultaneous entries remain the release targets.

All 20 software milestones passed. The five previously tracked physical-device checks still need the named equipment.

Build entries deliver a scoped behavior change and a regression check. QA entries add evidence for a distinct condition. A bug discovered while checking one boundary is fixed and counted under that entry. Repeated checks during rollout support release verification without giving the earlier milestone a second credit.

## Public roster and TV continuity

The primary agent owns `apps/web/display.ts`, the shared public view markup and styles it needs, and its integration. Independent QA uses the compiled browser entry and a disposable room.

| ID | Type | Acceptance |
| --- | --- | --- |
| D001 | Build | Show readiness and connection independently on the host and TV. A seat that already finished remains identified as finished while disconnected, a second seat can keep playing, and the TV contains public fields only. |
| D002 | QA | Induce an actual short controller connection loss followed by a reconnect during grace. Host and TV show Playing with Recovering, then Playing with Connected, and the authoritative week stays the same. |
| D003 | Build | Retain the visible TV city map through temporary upstream HTTP 503 responses. Recover the newest authorized location after the first successful response without reopening the TV. |
| D004 | QA | Revoke the display credential and confirm the old roster and active route disappear from the same browser. Authorize a new room in that profile and verify it displays only that room's identity and map. |
| D005 | QA | Use six players with the longest accepted roster names in a short 720p viewport. Confirm every name, public status and location fits, all six pawns remain visible, and the roster leaves most of the map unobstructed. |

## Shared-rule boundaries

The Programmer owns the focused rule fixture and any required game-core fix. Statistics and Math verifies exact settlement, version and monetary assumptions. The primary agent handles integration.

| ID | Type | Acceptance |
| --- | --- | --- |
| D006 | QA | Apply caffeine in consecutive weeks with a locked dose and action sequence. Measure tolerance's effect on the next study time and recovery after one week without caffeine. |
| D007 | QA | Put a weekly meal renewal just below its cash requirement and verify no charge. At the next eligible renewal, recalculate the current market price and tip and charge exactly once. |
| D008 | QA | Redeem an old Flip from Pawn at the ticket boundary. Preserve the physical copy, its paid basis, and expired battery and plan dates through save and restore. |
| D009 | QA | Appraise an old appliance snapshot with no paid basis after a market change. Use the frozen source's fallback valuation and post the exact appraisal amount once. |
| D010 | QA | Accept one online callback while another offered job and an unrelated pending application exist. Decline the other offer, keep the pending application, and mark the declined outcome correctly in private notice and history. |

Run this wave with the [shared-rule continuation suite](../tests/fixtures/continuation-rules.test.mjs).

## Independent browser acceptance

QA owns normal-entry fixtures and uses the actual compiled stage. Product defects discovered here go to the Programmer with a minimal reproduction, then QA reruns the same case.

| ID | Type | Acceptance |
| --- | --- | --- |
| D011 | QA | Buy the $16 Wallymart food item once. Check the clerk purchase quip, opaque receipt position and exact frozen product preview across Phone and Game Settings. Changing category clears the pinned preview. |
| D012 | QA | In the same Casino visit, enter a $12.34 wager, settle Slots and Dice, and verify the distinct receipts, outcomes and two-hour cost of each game. |
| D013 | QA | In alternating LAN play, hear the Poutine Palace venue track and purchase effect on the active controller only. After handoff the previous browser stops its private audio and the incoming browser plays its own visited venue track. |
| D014 | QA | Pin a Cinemeh ticket fee review through portrait-to-landscape rotation and beyond the idle preview timer. Escape returns focus to the trigger without charging, and a fresh confirmation buys exactly one ticket. |
| D015 | QA | From a simultaneous controller, use Room menu and Resume from the normal entry. Recover the same seat, portrait, location and ledger. Reopen the current venue with a clean selection and no extra trip. |

Run this wave with the [browser continuation suite](../tests/e2e/continuation-browser.test.mjs).

## Release artifact and supported entries

The primary agent owns release staging and deployment. QA independently opens the exact staged or published browser entry and reports specific results. The Project Manager reconciles the completed and outstanding checkpoints.

| ID | Type | Acceptance |
| --- | --- | --- |
| D016 | QA | Compare the SHA-256 of every emitted static asset against both the compiled HTTP stage and the CA-validated published HTTPS endpoint. Verify type, full length, and immutable caching. Check an intentional wrong-case path returns 404 on the Linux release. |
| D017 | QA | Exercise bounded, open-ended and suffix MP3 range requests against the intro and hospital audio. Compare exact returned bytes and headers, then verify out-of-range 416 and an empty HEAD response. |
| D018 | QA | Compare the body and revalidation headers for GET and HEAD at `/`, `/lan`, `/lan/`, `/display` and `/display/`. Unknown path and missing media requests return a JSON 404. |
| D019 | QA | Identify the actual running image and served content independently of copied source. Compare the packaged entry assets to the CA-validated healthy endpoint and confirm the owned Compose container, network and volume retain their intended identities. |
| D020 | QA | Exercise one meaningful transition in each published launch mode, including active-seat handoff and separate public and private simultaneous roles. Record the release identity, exact smoke outcomes and open device gates in this ledger. |

## Physical gates

C013–C017 remain tracked in the [previous queue](NEXT-50-BUILD-MILESTONES.md#open-equipment-checks). They require physical iPhone Safari, Android Chrome, a tablet with its software keyboard, a TV observed at a recorded viewing distance, and device sleep and wake during live travel. The [device runbook](../tests/e2e/physical-lan-checks.md) records the inputs and evidence to collect.

## Verification evidence

| Milestones | Verified result |
| --- | --- |
| D001–D005 | Independent Chrome QA passed all five cases against the compiled loopback entry on port 17466. The published runs verified independent week and connection status, a filled roster with six 24-character names and all six pawns at 720p, and a retained city map through repeated 503 responses. Revoking access during an actual trip cleared the old room before the same browser opened the newly authorized room. [Display continuation suite](../tests/e2e/continuation-display.test.mjs) |
| D006–D010 | Independent shared-rule rerun passed all five cases. Caffeine reduced an eight-hour study quote to 395 minutes, a $36.83 meal renewal skipped with $36.82 and retried at $46.19, the Flip retained its original $80 basis after redemption for $28, and the legacy appliance earned the current $18.62 advance. Accepting Stockroom Clerk now updates both affected private notices, retaining the unrelated pending application. [Shared-rule continuation suite](../tests/fixtures/continuation-rules.test.mjs) |
| D011–D015 | Independent Chrome QA passed all five cases against the compiled loopback entry on port 17466 and the subsequent published replay passed. The Wallymart and cinema cases matched frozen media and charged once. Casino settled two separate $12.34 wagers with two hours per wager. The active alternating controller decoded and played its own music and purchase sound, and private audio cleared at Ready. The resumed simultaneous controller retained its seat and ledger and opened a clean venue without new travel. [Browser continuation suite](../tests/e2e/continuation-browser.test.mjs) |
| D016–D018 | Independent HTTP checks on port 17466 and CA-validated published HTTPS checks matched all 426 compiled files byte for byte and passed both MP3 range contracts and all five GET and HEAD entry paths. The intentional wrong-case path returned 404 from the published Linux container. [Static continuation suite](../tests/e2e/continuation-static.test.mjs) |
| D019 | Independent Chrome 158.0.8127.108 QA opened the published `/`, `/lan` and `/display` with a verified CA chain, then matched the HTML and all 10 distinct requested JS and CSS files to the running container's build by digest. HTML SHA-256 was `846d82e77587dcb93322c39bdeda960bc79afa96b070f9d754ac842a4293506d`. The health response returned 200. The production project, network and original data volume stayed in place. [Release identity evidence](../.flf-data/d019-release-identity.json) |
| D020 | All 10 published Chrome baseline cases passed across the combined run and a later targeted rerun. They covered two one-screen weeks by desktop mouse and emulated touch, two alternating LAN weeks, two simultaneous weeks with a dedicated host and three controllers, final-seat contention, dropped-seat recovery, a contested paid application, a lost purchase reply, and reuse of a saved host session. During the initial concurrent batch, D004 and D005 received HTTP 429 when creating rooms, and the saved-host case received no creation snapshot. All three passed in the targeted rerun. [One-screen suite](../tests/e2e/local.test.mjs) · [Alternating suite](../tests/e2e/turn-based-lan.test.mjs) · [Simultaneous suite](../tests/e2e/lan.test.mjs) |

## Published release

The running FastLaneFamily image is `sha256:60fef72cf868d573ef36b9ae0b6ff08b4954049cc7343e318087b62d3318347e`. The `fastlanefamily` Compose project retained the `fastlanefamily_network` network and original `fastlanefamily_data` volume created December 2, 2026 at 18:40:49 UTC. Before and after inventories matched 16 other containers, eight network identities, and 235 volumes. The 146 existing core checks, five new shared-rule checks, and 11 protocol cases passed. The frozen VGA browser smoke passed and all 697 reference checksums matched. The final `npm run test:continuation-browser` run passed all 13 cases in 53.4 seconds with zero skips on the release-identical isolated stage at port 17467.

Open the [published game](https://192.168.4.219:17442/) to choose one-screen, two-browser alternating, or simultaneous play. The simultaneous room uses one dedicated host browser to drive the TV and a separate device for each player. [Launch and CA setup](../deploy/docker/README.md)
