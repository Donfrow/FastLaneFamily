# FastLaneFamily V2 next 50 software milestones

This queue follows the [20 completed software milestones](NEXT-20-SOFTWARE-MILESTONES.md) and carries forward the approved [gameplay](GAMEPLAY.md), [architecture](ARCHITECTURE.md), [systems](SYSTEMS-AND-ITEMS.md), [QA plan](IMPLEMENTATION-AND-QA.md), and [frozen VGA venue standard](../reference/v1/SHOP-INTERFACE.md). The five [physical checks](../tests/e2e/physical-lan-checks.md) remain tracked separately.

All 50 software milestones passed. The published release passed the full three-mode smoke. Five earlier physical-device checks still need the named equipment.

Each item covers a distinct boundary in the approved game. Deterministic fixtures record seeded starting facts and exercise actual shared rules. Browser cases use the compiled entry and the normal game controls unless an explicit authority boundary needs direct protocol evidence. The primary agent integrates in waves, assigns one production writer per file, and asks independent QA to rerun proven fixes.

## Shared gameplay

The Programmer owns the focused [rules fixture](../tests/fixtures/next-wave-rules.test.mjs) and any needed core parity fixes. The Architect reviews shared state changes and Statistics and Math verifies exact odds, rounding and recovery boundaries.

| ID | Acceptance |
| --- | --- |
| E001 | Resolve a saved prepaid weekly food order whose legacy SKU is absent. Return its outstanding money once and preserve unrelated orders. |
| E002 | Order a delivery snack after restaurant refusal history is established. Preserve the restaurant refusal counter and apply only the snack's committed effects. |
| E003 | Order a Prime scooter, then reject a second scooter while the original order is pending. Recheck eligibility after the first order's lifecycle resolves. |
| E004 | Pay a future move, then prepay the old rent twice before activation. The new lease replaces the old rent calendar at activation without charging for the move twice. |
| E005 | Settle the old lease's eviction deadline with an already-paid eligible move scheduled. The move averts eviction and does not forgive old arrears. |
| E006 | Sell a Pawn item in a discounted market and verify the resale quote respects the 55% catalog floor. |
| E007 | Expire a Pawn ticket whose payoff exceeds normal resale and list its collateral at exactly one cent above payoff. |
| E008 | Apply extreme venue shocks to exchange quotes, verify both allowed price bounds, and retain the prior week's snapshot. |
| E009 | Exercise exact half-cent savings interest and prepare the same week twice. Interest rounds as specified and is credited once. |
| E010 | Check each loan offer tier at its threshold and confirm deflation does not lower the new rate below its approved floor. |
| E011 | Commit a Casino result with fractional-cent return. Verify rounded gross payout, the exact net, and recorded time. |
| E012 | Consume different drinks in one week to exercise cumulative alcohol exposure, then verify the next personal week's reset. |
| E013 | Buy one matching book after course levels have started. Its discount applies to later eligible levels only, with no retroactive payment or credit. |
| E014 | Visit the Dietician and Doctor on the same medical timeline. Verify independent attendance, and diet advice on both sides of the 80-Health cutoff. |
| E015 | Catch up missed loan bills at the twice-principal ceiling. Preserve the fixed contract rate and advancing due date, with no repeated interest during save and reload. |

## Browser venue and private actions

The QA Tester owns the [browser fixture](../tests/e2e/next-wave-browser.test.mjs). The Programmer receives any verified product issues and the Graphic Designer checks the frozen source only for an observed art mismatch.

| ID | Acceptance |
| --- | --- |
| E016 | Select a Cinemeh concession and compare its decoded frozen food art against the separate selected film poster. |
| E017 | Settle a film ticket, then cancel a concession review on that visit. The canceled item adds nothing to cash, time or purchase history. |
| E018 | Buy the Gummy Bag during the same cinema visit. Verify its $14 receipt, unchanged hours, and distinct purchase sound. |
| E019 | At Bovine, begin with a partially completed course, inspect its prerequisite and enter Study from the details rail. Keyboard Cancel returns to the right origin without progress. |
| E020 | Resize Bovine with the selected track and education tree open. The existing progress, highlighted prerequisite and useful connector lines survive reflow. |
| E021 | Use the reopened prerequisite review and pay its displayed cash and time once to advance that prerequisite only. |
| E022 | Open simultaneous Hospital views for two players. One player's committed consultation speaker and result remain on that player while the other player's venue retains its own state. |
| E023 | Observe the native consultation purchase sound on the payer's controller and check the peer has no corresponding cue. |
| E024 | Rotate with a committed Hospital consultation visible. Dismiss the speaker and retain the paid result in its right rail. |
| E025 | Compare two simultaneous Threads visitors' seat-specific costume stock. Each sees a stable selection of two or three distinct costumes, following the frozen per-player rotation. |
| E026 | Decode a pinned Threads item in each controller and compare the registered frozen PNG bytes for those different selections. |
| E027 | Switch category or view on one Threads controller while a second has a receipt. Only the initiating controller's selection changes. |
| E028 | Cancel a Smart Prime review using keyboard in short landscape. Read the exact shipping and restore focus to the initiating item. |
| E029 | Leave the controller using the supported room menu flow after canceling a private delivery review. The abandoned draft commits no order. |
| E030 | Resume the same authority and seat, place a fresh authorized Prime order and verify a single purchase, debit and receipt. |

## Travel, authority and public display

The primary agent owns the [authority fixture](../tests/fixtures/next-wave-authority.test.mjs), the [TV browser fixture](../tests/e2e/next-wave-display.test.mjs), and the respective server and client writes. QA verifies through different browser profiles on the staged entry.

| ID | Acceptance |
| --- | --- |
| E031 | Redirect partway along an edge in the reverse direction. Preserve the exact starting anchor and already-earned position. |
| E032 | Issue an early or backwards redirect timeout. The stored live review survives until an eligible authority time. |
| E033 | Confirm a redirect after the remaining time budget has exhausted. Settle accrued travel once without claiming the new venue. |
| E034 | Review a redirect, then test authority with insufficient funds. Reject confirmation with its active review intact and no additional fare. |
| E035 | Interrupt one millisecond before arrival. Charge just the traversed distance and leave the intended destination unclaimed. |
| E036 | Send competing proofs for one dropped seat. Only the approved claim is granted and another dropped seat remains independently recoverable. |
| E037 | Cancel one pending rejoin request. A separate pending request remains usable and the original seat remains dropped. |
| E038 | Poll the host roster at one request's exact expiry while another has one millisecond left. Hide the expired approval immediately and retain the still-valid one before housekeeping. |
| E039 | Finish a match with an earlier recovery request pending. It cannot authorize a claim, and the display credential still exposes public state only. |
| E040 | In alternating play, reject the creator's request to kick their own seat. The creator can still remove the peer for the valid current week. |
| E041 | Keep the same map and neutral status nodes mounted across repeated unauthorized TV polls so the status is not reannounced solely by DOM replacement. |
| E042 | Open the clean TV entry during a cold upstream failure. Keep a single connecting state and accept the first genuine authorized game snapshot after recovery. |
| E043 | Start and finish a real named route. The TV announces its departure and arrival once each, including after further successful polls. |
| E044 | Revoke a display grant and introduce a temporary failure before regrant. The old roster stays cleared until a new authorized response. |
| E045 | Navigate away and back through ordinary browser history during a live route. The TV reflects the route's authoritative settlement on return. |

## Integration and release

The Project Manager verifies role entry boundaries and integration evidence. The primary agent owns rollout and product fixes. An independent QA pass verifies browser actions and deployment identity.

| ID | Acceptance |
| --- | --- |
| E046 | Open the three normal entry paths in separate fresh Chrome profiles. Each loads its own entry module; clean TV only fetches its public display feed and does not run controller or local application modules. |
| E047 | Open a named host Kick review before a legitimate weekly rollover. The previous-week confirmation cannot remove a seat in the new week. A current-week review can be reopened and canceled through keyboard focus. |
| E048 | On installed Firefox, load the compiled TV entry in an authorized profile and observe authoritative public state through a controlled phase or presence change while a separate controller remains playable. |
| E049 | Run integration after the final gameplay changes, match the staged bundle to running release identity, and verify the CA-trusted endpoint and unchanged Compose resources. |
| E050 | Complete the published three-mode action smoke and report distinct milestone evidence, earlier physical gates, the actual runtime image and launch instructions. |

## Evidence

Record a fixture or observed browser action, exact state or money outcome, browser or runtime, and stage with each accepted entry. When a scenario uses a seeded fact or network simulation, name it alongside the real command or screen exercised.

Use `npm run test:wave-e-rules` for the gameplay and authority fixtures. For `npm run test:wave-e-browser`, set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the disposable compiled stage. E048 uses the installed Firefox path or `FASTLANE_FIREFOX`, and records the actual browser version.

| Milestones | Verified result |
| --- | --- |
| E001–E015 | All 15 focused rules cases passed. The final combined rules and authority suite independently passed all 25 cases without skips. Exact checkpoints include the one-time $26.99 refund for a retired weekly meal, a 55% Pawn resale floor, gross payouts of 2¢ and 5¢ on one-cent Casino wins, an Accounting study level reduced from 480 to 420 minutes after buying the matching book, and capped loan interest across missed bills after a 99¢ settlement. [Rules fixture](../tests/fixtures/next-wave-rules.test.mjs) |
| E016–E018 | Independent compiled Chrome QA matched the film poster and separately selected concession PNG to frozen art. Canceling Candy Bar preserved the earlier settled ticket, balance, clock and sound count. Gummy Bag charged $14 and produced a new decoded purchase cue. [Browser fixture](../tests/e2e/next-wave-browser.test.mjs) |
| E019–E021 | Browser QA reproduced that opening Study from a prerequisite control replaced the selected dependent course and lost the focus target. The fixed adapters retained Data Structures across both paid and free prerequisite levels, rotation and cancellation. The last Confirm advanced Programming Fundamentals from one to two levels without another tuition charge. [Browser fixture](../tests/e2e/next-wave-browser.test.mjs) |
| E022–E024 | Two simultaneous Hospital controllers kept their distinct Doctor and Dietician frozen illustrations, result, purchase audio and exact cash. Rotation and speech dismissal preserved the payer's right-rail receipt, the peer kept its own report, and the host omitted the private consultation. [Browser fixture](../tests/e2e/next-wave-browser.test.mjs) |
| E025–E030 | Independent staged Chrome QA matched two different Threads costume previews to frozen PNGs. The peer changed category before checkout and after the receipt appeared. The buyer's pin and receipt stayed intact. In a separate Prime scenario the controller rotated its $129 review to 844 × 390, used Escape to restore focus without charging, and resumed its room without the old draft. A fresh order charged $129 once. The five grouped E016–E030 browser journeys passed on port 17468 in 35.95 seconds without skips. [Browser fixture](../tests/e2e/next-wave-browser.test.mjs) |
| E031–E040 | All 10 focused cases passed. The combined transport and room regression run passed 24. The host now omits an approval at its deadline, while a separate approval with one millisecond left remains eligible. [Authority fixture](../tests/fixtures/next-wave-authority.test.mjs) |
| E041–E045 | All five compiled TV browser tests passed. The previously deployed view recreated its neutral status during repeated unauthorized polls. The corrected view kept the original nodes mounted. Cold recovery, actual departure and arrival announcements, revocation through an injected temporary failure, and ordinary Back and Forward restored public state correctly. [TV browser fixture](../tests/e2e/next-wave-display.test.mjs) |
| E046–E048 | All three independent tests passed on compiled stage port 17468 in 20.9 seconds without skips, and the final stage on port 17469 passed all eight display and integration cases. Chrome loaded separate local, LAN and TV application chunks. A stale Week 1 Kick request received 409 and left both Week 2 seats intact. Canceling the current review restored focus without a revision change. Firefox 161.0.1 advanced the authorized clean TV to Week 2 while a separate controller could act. The TV had no private controls and its session request returned 401. [Integration fixture](../tests/e2e/next-wave-integration.test.mjs) |
| E049 | The running image served CA-validated health 200. Independent Chrome 158.0.8127.108 opened all three entry paths and matched their served HTML and 10 distinct JS and CSS files against the final build. HTML SHA-256 was `fe44bcb365950beeb0739f87a2b3a71fbe159de6a89456af426567b2cca0a758`. Fresh and reused TV profiles retained one neutral status through three 401 polls. Before and after inventories matched 16 other containers, eight network identities and 235 volumes. The original game volume retained its December 2, 2026 18:40:49 UTC creation timestamp. [Browser and build identity](../.flf-data/e049-independent-browser.json) · [Independent container inspection](../.flf-data/e049-independent-docker.json) · [TV release evidence](../.flf-data/wave-e-tv-release.json) · [Resource inventory](../.flf-data/wave-e-release-resources.json) |
| E050 | The final release-identical stage on port 17469 passed all 13 wave browser cases in 44.8 seconds. One organized published HTTPS run passed 10 of 10 cases in 137.2 seconds, all without skips. Both local inputs, alternating LAN, and simultaneous play with one host and three controllers each completed two weeks. The run also checked six-seat contention with both eligible applicants spending time, exact recovery of a named dropped seat, one settlement after a lost purchase reply, and saved-host resume. Published static regression also matched all 426 compiled assets and passed Linux case and audio range checks. [One-screen suite](../tests/e2e/local.test.mjs) · [Alternating suite](../tests/e2e/turn-based-lan.test.mjs) · [Simultaneous suite](../tests/e2e/lan.test.mjs) · [Static suite](../tests/e2e/continuation-static.test.mjs) |

## Published release

The [published game](https://192.168.4.219:17442/) runs image `sha256:6be2b620294bac52db973aecb8ee06cba7031815786a5b7fc8fb591a3534659e` in the existing `fastlanefamily` Compose project. Select **Play on one screen**, **Take turns on two browsers**, or **Play at the same time**. Simultaneous play keeps a dedicated host browser and its TV view alongside one controller device per player. Follow the [LAN certificate and startup instructions](../deploy/docker/README.md).
