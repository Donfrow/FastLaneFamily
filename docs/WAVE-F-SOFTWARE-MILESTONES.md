# FastLaneFamily V2 software milestones F001–F050

This wave continues the completed [E001–E050 handoff](NEXT-50-SOFTWARE-MILESTONES.md). The frozen [VGA venue standard](../reference/v1/SHOP-INTERFACE.md) and the original project's AGENTS.md and SHOP-INTERFACE.md informed the changes. The V1 sources and frozen snapshot were left intact.

The work follows the existing [91/100 approval for dedicated-host play and isolated deployment](BASELINE-REVIEW.md#revision-3). The release pairs full gameplay on a disposable stage with read-only browser and byte checks on the published endpoint. This keeps test matches out of the live database while checking that the staged build is the one players receive.

**50 of 50 software milestones passed.** Each row has one acceptance boundary. A row counts after its check passes on the corresponding stage. The [physical LAN gates](../tests/e2e/physical-lan-checks.md) retain their existing C013–C017 identifiers.

## Gameplay parity

The frozen Lucky Strike offer caps buffet time to what remains and allows checkout at zero. The frozen time rules preserve the reason for an action overrun and deduct it only after ordinary start penalties. V2 now follows these behaviors and retains a generic reason for older balances without saved attribution. The [parity fixture](../tests/fixtures/wave-f-parity.test.mjs) passed all 16 cases.

| ID | Verified outcome |
| --- | --- |
| F001 | A paid buffet at 0 hours uses exactly $20.00 and keeps the player at Lucky Strike. |
| F002 | A 0-hour paid buffet rejected at $19.99 changes neither cash nor meals. |
| F003 | A losing final wager can leave $0.00 and 0 hours, with the earned buffet still collectible. |
| F004 | A buffet with 23 minutes left consumes exactly 23, adds no carryover and records a single meal and $20.00 when the venue closes. |
| F005 | Leaving the casino with an unused comp restores the $20.00 offer even when the weekly stake persists. |
| F006 | A short doctor visit records its exact wait in the owner's next Hours Lost notice after serialization. The peer and public projection omit the reason. |
| F007 | A short Cinemeh visit attributes its precise carryover to the selected screening title. |
| F008 | A Bovine overrun records study time and preserves the paid $60.00 tuition and free next level. |
| F009 | A four-minute start to a paid library application records a $5.00 fee and 26 minutes carried as job application time. |
| F010 | An ordinary penalty of 3,660 minutes leaves an existing 20-minute carryover unchanged until the following available week. |
| F011 | A saved 20-minute unattributed balance applies before new named study time, leaving precisely 25 named minutes after partial payment. |
| F012 | Consecutive overruns for the same activity share one loss line while a later garbage search retains its own line. |
| F013 | A dietician overrun records 75 minutes in its own line and creates no doctor treatment record. |
| F014 | A garbage search with seven minutes left records 23 minutes of carryover under its own reason. |
| F015 | A nine-minute dine-in start at BJ’s Tavern records 51 carried minutes and one $22.00 chicken meal. |
| F016 | A treadmill workout with 22 minutes available increases Health by four points, carries 98 minutes and leaves one $240.00 purchase in the recap. |

## Focused rules regressions

The [rules regression fixture](../tests/fixtures/wave-f-regressions.test.mjs) passed all 21 cases.

| ID | Verified outcome |
| --- | --- |
| F017 | A $4.00 pantry purchase can spend the last cent while a zero-hour shop stays open. |
| F018 | A $3.99 starting balance rejects a $4.00 pantry purchase without changing inventory or time. |
| F019 | Closing a zero-hour shop records one $4.00 recap entry and replay returns the same settlement. |
| F020 | A bulk pantry pack at 3/4 still blocks a second pack until its last serving is discarded. |
| F021 | Spoilage combines four lost servings across separate packs without consuming interleaved pantry food. |
| F022 | A $24.99 budget against a $25.00 automatic repair leaves the money and broken fridge, then trims newest cold food. |
| F023 | Repairing an equal-model spare preserves the active appliance and both paid-price records. |
| F024 | A working computer at home gives no computer access from another apartment. |
| F025 | A shop or nonowner cannot discard another seat's stored food. |
| F026 | A 5,000-minute carryover falls to 1,760 minutes after the available personal time and then clears independently of the peer. |
| F027 | A 481-minute Work for Week records one full shift and a paid one-minute tail with legitimate experience. |
| F028 | A Cinemeh poster cannot charge a ticket or record attendance from Corner Stop. |
| F029 | The five-film lineup is common, with distinct Happiness gains scoped to the viewing seat. |
| F030 | Fractional shares are refused without changing savings or holding basis. |
| F031 | A savings withdrawal accepts the last safe cent and blocks two cents at the same cash boundary. |
| F032 | An unaffordable full payoff leaves the due $1.00 partial cash payment available without touching savings. |
| F033 | A branch robbery caps the victim's loss at $150.00 and skips a random roll for an empty account. |
| F034 | A brokerage event removes its final share and that holding's cost basis, keeping savings intact. |
| F035 | Fixed prices keep their quoted cents while adjustable prices apply market rounding. |
| F036 | An existing market episode keeps its final week without another random draw. |
| F037 | The exact warehouse closure threshold leaves it open, while the lower roll closes it permanently. |

## Browser venue and release verification

The [venue browser fixture](../tests/e2e/wave-f-venue.test.mjs) and [career keyboard fixture](../tests/e2e/wave-f-keyboard.test.mjs) use the compiled browser entry. The shared venue renderer restores the exact focused catalog control and retains the scroll position for the same receipt and selection.

| ID | Verified outcome |
| --- | --- |
| F038 | Idle Cinemeh poster rotation retains focus on the exact film, and keyboard Enter selects that film. |
| F039 | Local Wallymart at 640 × 320 retains an overflowing 4/2 receipt across Phone and Settings, then presents a fresh private venue for the next seat. |
| F040 | A native reduced-motion change retains the focused Dollarish product and leaves the idle item unselected. |
| F041 | A peer update preserves a Wallymart receipt scroll, and a new receipt starts at its own scroll origin. |
| F042 | An exposed map link opens a paid trip from a shop, and Cancel preserves cash, selection and the purchase receipt. |
| F043 | The inspected Bovine prerequisite and right-rail scroll survive peer travel and opening and closing Phone settings. |
| F044 | A peer moving on the map leaves a paid Doctor report and charge intact on its owner's controller. |
| F045 | Buying directly from the idle local Cinemeh preview pins the purchased poster until an explicit selection changes it. |
| F046 | The LAN controller pins the poster paid for from its idle Cinemeh preview. The peer and host see no result or preview. |
| F047 | A real final-hour casino journey exposes the free buffet at zero hours on the VGA map and settles only on exit. |
| F048 | Keyboard inspection in the one-screen Employment Office retains focus on Box Folder and Tab continues from there. |
| F049 | An exact non-first Bovine course remains focused in LAN on inspection and after a peer ends their week. |
| F050 | The CA-validated disposable stage and published build match, the three real browser modes pass, and the scoped rollout preserves the release's existing Docker network and data volume plus unrelated Docker resources. |

## Release evidence

TypeScript and the production build passed. The full Node 24 rules and protocol matrix passed **233 of 233**, including SQLite restart and isolated restore. The V1 frozen browser smoke opened the VGA map, both layered shop scenes and playable audio. The read-only snapshot audit verified 697 file checksums and 612 asset references with zero missing paths and zero browser errors.

Independent QA verified **26 distinct Chrome browser cases** on the final compiled disposable HTTPS stage. The main run passed 25 cases and exposed an outdated roster assertion. The targeted presentation rerun passed both tests after the assertion was updated to the host's current **Disconnected** label. All three modes completed two weeks through the normal entry. The simultaneous case used one dedicated host, three independently authenticated controllers and the public TV view. In the separate six-seat contest, both applicants spent 120 minutes, one was hired, and replay spent no additional time. Private cash, hours, activity, receipts and music stayed with the controller. An additional zero-hour buffet check verified that the server recorded one free meal and then waited for the other seat.

The prior-wave browser matrix, final-hour actions, and private start notices passed **20 of 20** on the compiled HTTP stage. This run included the installed Firefox 161.0.1 clean-TV check. The final HTTPS stage and the published endpoint each passed all three static checks for exact assets, MP3 range responses and entry caching. The published check also passed the Linux filename-case assertion.

The [published game](https://192.168.4.219:17442/) runs image `sha256:2e30608af73973cf2bfc0c0006198d698537e042d087e6d97187fcd6acf9b39e` with Node 22.23.5. The image is healthy and the served HTML SHA-256 is `53c5c87a50fea51e70f236c813b08dbec8b0406aec1d2362987cc1bc45697b13`. The deployed server and rules files matched the verified workspace byte-for-byte.

The Compose update checked zero players immediately before replacing only the `FastLaneFamily` app in `fastlanefamily`. It preserved the existing `fastlanefamily_network` ID, the `fastlanefamily_data` creation timestamp, 16 other container IDs, eight network IDs and 235 volumes. CA-verified health returned 200 and all **426 compiled assets** matched by SHA-256. Independent Chrome 158.0.8127.108 opened the three mode launchers, controller entry and clean TV, and matched 10 requested JavaScript and CSS assets. The published smoke made zero API writes. Gameplay checks used disposable databases. [Docker evidence](../.flf-data/wave-f-release-resources.json) · [Published Chrome evidence](../.flf-data/wave-f-published-entry.json)

Physical iPhone Safari (C013), Android Chrome (C014), tablet keyboard and dock (C015), TV viewing distance (C016), and device sleep and recovery (C017) remain open. The required equipment was unavailable for this wave.

```powershell
node --test --test-isolation=none tests/fixtures/wave-f-parity.test.mjs tests/fixtures/wave-f-regressions.test.mjs
node --test tests/e2e/wave-f-venue.test.mjs tests/e2e/wave-f-keyboard.test.mjs
```

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the disposable compiled origin for the browser command. To play, open the published game and select **Play on one screen**, **Take turns on two browsers**, or **Play at the same time**. For the last option, the host creates the room, each controller joins with the displayed code, and the host opens the optional clean TV view. For LAN launch and CA trust, follow the [Docker instructions](../deploy/docker/README.md).
