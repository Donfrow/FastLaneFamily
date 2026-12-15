# Twenty additional FastLaneFamily milestones

These milestones extend the deployed V2 browser game and close gaps from the frozen VGA reference. Browser evidence covers actual game controls, actual Chrome or Edge where stated, and emulated device conditions. Physical device sign-off is tracked separately.

All 20 software milestones are verified. The final run passed 33 browser-suite cases against the deployed HTTPS entry or the same production bundle over loopback, 56 shared-core checks, and five room and SQLite protocol cases. The frozen V1 entry matched all 697 checksums with no missing browser resources.

| # | Milestone | Acceptance |
|---|---|---|
| 1 | Career plans from remote listings | Save or replace a plan through the library or a working Smart phone. Canceling university travel preserves the listing. Confirmed travel and the plan stay private. |
| 2 | Hops and Scotch storefront | Use the frozen sign, brick and shelf textures. Verify a priced purchase and an opaque receipt on desktop and phone layouts. |
| 3 | Apartment desk transactions | Submit a job application and Prime order from the desk. Verify one charge, reload, delivery and the job decision. |
| 4 | Transparent coworker portraits | Show Brad, Colton, Lei and Grandma over the existing venue backdrop with the default mouth overlay absent. Retain their selected portrait art. |
| 5 | Park result dismissal | Clicking, tapping or activating the scenery clears the result and preview while staying in the park. Keep the result X. |
| 6 | Staffed venue dialogue | Provide 20 short greetings each for 30 venues. Preserve frozen greetings, conditioned casino dialogue and purchase quips. |
| 7 | Employment Office records | Show the current job, filter by job level and inspect private education progress. Study stays at Bovine University. |
| 8 | Retail checkout and preview | Verify representative store transactions and opaque receipts. Restore Cinemeh concessions beside the film program. |
| 9 | Belongings and residence | Check installed and spare appliances, neutral inventory, visitor exterior and empty categories at home and camp. |
| 10 | Casino table and reels | Use the dice and lever, live wager totals, Max, and authoritative stopped values. Reduced motion skips the reveal. |
| 11 | Last-hour Study and consultation | Play the end-of-time cue once. Keep the venue open and settle once when the player leaves. |
| 12 | Delivery boundary cases | Verify the refusal streak, guaranteed tip reset, prepaid swap, insufficient funds, renewal, and multiple delivery copies. |
| 13 | Employer search | Add substring and wildcard queries to office and remote listings. Preserve keyboard editing and clear the query at private handoff. |
| 14 | Lobby isolation | Verify two independent rooms, expired and wrong codes, scoped credentials, and a concurrent start and join. |
| 15 | Downloaded host recovery | Recover the host in another browser using the downloaded secret. Invalidate the previous session and reject reuse while the read-only TV keeps working. |
| 16 | Shared claims after removal | Preserve a committed Pawn Again purchase and current-week hire. Reopen the eligible vacancy once after rollover. |
| 17 | Weekly barrier and restart | Check finished and unfinished disconnected seats, joint winners, and process restart after settlement while the next briefing is pending. |
| 18 | Chrome and Edge keyboard travel | Open a fare review from the map, put focus inside it, restore focus on cancel, and confirm once through a small viewport change. |
| 19 | Tablet settings, touch and reconnect | Preserve pending checkout on rotation, return directly from a focused settings edit, and resume an alternating LAN turn after offline transition and reload. |
| 20 | Clean TV at 720p and 1080p | Keep readable room status, roster and headline inside the map during a three-controller room, with visible live pawns and a read-only feed. |

## Reproduce the checks

- Milestones 1, 7 and 13 use `npm run test:career-discovery`. The browser saved plans from real library and Smart listings with no planning charge and checked the current job, paid study progress, employer search, and handoff privacy.
- Milestones 2, 4, 5, 8 and 9 use `npm run test:presentation` and `npm run test:retail-matrix`. In-game checks compared the Hops textures, selected product art and worker backing scene against frozen bytes. The retail suite purchased one representative item from each of the 16 retail venues. Neutral inventory was tested in occupied and empty apartments, and at a Week 11 campsite.
- Milestones 3 and 12 use `npm run test:work-computer`, `npm run test:delivery` and the five delivery edge cases in `npm run test:core`. The desk placed one $110.00 Prime order and spent 30 minutes on a free application. Replay and reload preserved both. The fridge installed in Week 2, and the application became an offer in Week 4.
- Milestones 6, 10 and 11 use `npm run test:core`, `npm run test:casino-stage` and `npm run test:final-hour`. The greeting fixture checks all 30 staffed venues and every frozen purchase line. Casino tests compare the committed values to the rendered result. The university and hospital cases hear one end-of-time cue and return through Ready after closing.
- Milestones 14–17 use `npm run test:protocol` and `npm run test:host-recovery`. The room fixtures include a concurrent join and start, stale and expired state, preservation of a sold listing, removal versus active travel and recovery, joint winners, and a process restart during the next briefing. The browser tests the downloaded host key and the already-open public display.
- Milestones 18–20 use `npm run test:device-matrix` and `npm run test:lan`. Chrome and Edge test keyboard travel. Tablet viewport and offline emulation exercise rotation and private turn recovery. The clean TV runs at 720p and 1080p alongside three separate controllers.

The published game is [FastLaneFamily](https://192.168.4.219:17442/). Its Docker service remains in the `fastlanefamily` Compose project with `fastlanefamily_data` and `fastlanefamily_network`. Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` for independent browser checks. [Complete browser QA instructions](../tests/e2e/README.md)

Physical iOS Safari, Android Chrome, independent Wi-Fi trust, device sleep, and TV viewing distance require access to the corresponding devices. Chrome and Edge browser evidence does not certify those checks.
