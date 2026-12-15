# V2 build and verification

The Project Manager assigned the V1 capture, the shared rules and browser implementation, and independent browser QA. The team used the approved plan, revision 3, scored at 91/100. Local play passed its browser gate before LAN implementation began.

## What is playable

- Shared-device play supports one to six seats. Enter two names for the tested slice. After Ready, travel to Poutine Palace, buy a meal, work a paid shift and use End Week inside the map. Pass the device at the next Ready screen. The game continues after two weeks.
- Two-browser turn-based play gives one player at a time control of the map. The first browser creates the room and plays Seat 1. The second joins by code and plays Seat 2. End Week passes the turn, and the town advances after both seats finish.
- Simultaneous play uses one nonplaying host browser and one controller per seat. The host creates a code-based lobby, starts the week, watches the live map and public news, approves a selected dropped-seat recovery, and removes connected or disconnected players. Player screens receive their own balances, hours, commands and recap. The waiting screen locks a settled seat until the others finish.
- The browser and LAN server run the same TypeScript rules. The server commits each room revision and its command receipts to SQLite. An unfinished disconnected seat holds rollover until it reconnects or the host removes it.

## Evidence

| Check | Observation |
|---|---|
| Frozen V1 VGA entry | 697 files matched the working-tree source by SHA-256. The browser checked all six districts, Dollarish, Corner Stop, a purchase, phone return and MP3 playback. 612 case-sensitive references were verified. [Capture and exact gaps](../reference/v1-capture.md) |
| Local browser | Chromium completed two weeks with two seats using desktop input and emulated phone touch. The seeded protest made the rideshare fare $17.00 in Week 2 after $11.00 in Week 1. A $19.00 meal and $90.00 shift committed once per turn. Four settlements reached the Week 3 Ready gate. |
| Local privacy and layout | QA checked DOM, focus, live announcements and audio at Ready. Travel review survived portrait-to-landscape rotation and purchase review survived landscape-to-portrait rotation. End Week remained within the map. |
| Venue behavior | Dollarish and Corner Stop retained separate portrait layers and exposed destinations. Dollarish showed its pantry receipt between categories and actions and returned to the selected item after Phone and Game Settings closed. A final-hour shift left Poutine Palace open for a zero-time purchase, and closing it settled the week. |
| LAN browser | At the published Docker HTTPS entry, one host and three isolated Chromium controller sessions finished two weeks. QA observed live pawn movement, a public headline, a persistent map during moderation and role-scoped HTTP and WebSocket views. It exercised host refresh, explicit recovery selection between two dropped seats with the same name, cancellation and host approval, a dropped-player kick that advanced the week, a connected-player kick that cleared the controller, and room closure after the last kick. |
| Six-player room and shared claim | A separate host and six controller sessions filled a room and rejected an extra join. Two controllers contested the same Dollarish vacancy version. Exactly one was hired. The updated application rule charges both applicants two hours and leaves cash unchanged. |
| LAN persistence and retries | A protocol test killed and restarted an isolated Node process with a trip pending. The persisted fare and command receipts replayed once. It also checked seat-proof recovery, stale kicks, wrong-role requests and the host recovery secret's one-time use. A targeted Docker restart preserved the container ID, authorized host and player sessions, room week, balances, hours and original fare, purchase and settlement receipts. A browser test dropped a committed purchase response. The controller retried the same command ID and received one meal for one $19.00 debit. |
| Docker isolation | Docker Engine and Compose were reached outside the default workspace sandbox. The new container uses the fastlanefamily Compose project, fastlanefamily_network, and fastlanefamily_data. The port is bound only to the private Ethernet address. Existing container, network, volume and image inventories were preserved. The host verified the published HTTPS certificate chain and IP. |

Browser evidence is in [tests/e2e/evidence](../tests/e2e/evidence). Run the checks with `npm run test:snapshot`, `npm run test:reference`, `npm run test:core`, `npm run test:local`, `npm run test:protocol` and `npm run test:lan`. The local browser test expects the Vite development server, and the LAN test expects `FASTLANE_LAN_URL` to point at the running LAN browser entry. Use `npm run check` and `npm run build` for the type check and production bundle.

## Differences and open checks

- The original two-week slice used a Poutine Palace job, starter rideshare access and a small selection of venues. The later parity sections record the systems tested after that first milestone.
- V2 puts End Week on the map, confirms paid rideshare explicitly, and always gates local multiplayer turns with Ready. The map uses the V1 atlas and district assets with seeded closure and news fixtures.
- The travel section records the later redirect and optional clean TV implementation.
- Browser touch and rotation were emulated. Actual TV presentation, separate phones over Wi-Fi, installed CA trust on controllers, iOS Safari, Android Chrome, device sleep, and physical rotation with browser chrome and the keyboard remain unverified.

## Portrait and music restoration

The initial playable build deferred appearance selection and background music. The correction restores all 12 V1 appearances, with six source PNGs and six appearances drawn using the source VGA geometry. Player choices identify the active player and map pawns. An eligible coworker replaces the clerk portrait while the venue keeps its backdrop. The clerk's speaking layer applies to the default portrait.

All 37 copied music files matched the frozen V1 files by SHA-256. The playable scenes use the V1 intro, travel, mapped venue, public news and private weekend tracks. Music and sound effects have separate device settings.

Independent `npm run test:presentation` passed at the real local and deployed Docker entries. It checked portrait selection, Ready and rejoin, the mounted venue backdrop during a worker change, native music playback and mute behavior, audio cleanup on handoff and removal, and MP3 byte-range delivery. Four illustrated V1 portraits are opaque and can cover the venue backdrop when displayed as workers. [Browser evidence](../tests/e2e/README.md)

## Two-browser room check

Independent `npm run test:turn-based` played two full weeks through the published Docker entry using two isolated browser sessions. It verified the fixed two-seat lobby, creator-only room management, private waiting screens, server rejection of out-of-turn commands, original settlement receipts on retry, and portrait and balance recovery on reload. Separate protocol tests restarted the server during Seat 2's turn and verified that control stayed with Seat 2 until settlement or removal. [Browser evidence](../tests/e2e/README.md)

## Stage 3 food and home inventory

V2 uses the frozen catalog names, prices, meal effects, and thumbnails for 28 offers across Poutine Palace, Dollarish, Corner Stop, Wallymart and Discount Dave’s. Advanced food mode is selected at game setup and applies to the match. It adds store-for-later to Poutine Palace meals. Auto Eat is private to each player and takes the oldest stored meal at settlement when one is still required. A stove or microwave gives the V1 cooking bonus once.

Only canned food in this wave uses the four-slot pantry. Cold purchases may exceed capacity, and the newest excess spoils at the start of that player's next week. A working basic fridge holds two meals. Installed fridges replace that capacity, freezers add capacity, and spare appliances stay in My Belongings. The residential views use the frozen apartment interior and exterior art. Visitors see rental information, and residents manage their own Food and Appliances.

Independent `npm run test:food` checked the frozen V1 fixture and played through the real local and deployed LAN entries. Checks covered pantry checkout, cold overflow, newest-first spoilage, private notices, manual Eat and Discard, seat-specific Auto Eat, upgraded capacity and a lost grocery reply that retried with one charge. The desktop receipt grew to show its entire storage warning. The core suite checked legacy migration and the cooking bonus, and the LAN protocol test retained stored food and preferences across restart. [Browser evidence](../tests/e2e/README.md)

The Entertainment inventory category is available and empty. Existing rooms migrate their legacy pantry purchases by item ID. The V1 distinction between canned and non-canned foods applies to the migrated stock.

## Stage 3 housing

Starting Slum Lord and Gated leases follow the V1 amounts of $1,120.00 and $1,300.00, due at Week 4 and every four weeks thereafter. An older LAN room without housing state starts billing at its first current or upcoming four-week boundary after the update. Prior weeks do not produce new charges. Rent uses cash at settlement. A shortfall starts a six-week deadline for current-lease debt and leaves total arrears payable.

Residents can prepay at home, and players can make a separate arrears payment from Housing. Visitors can sign a confirmed lease for a move at the next four-week boundary. Evicted residents move to West End Park, lose appliance power and retain two cold-storage spaces. Their food packs and appliance copies face the V1 weekly 80% theft risk. Post-eviction leases apply the 20% upfront surcharge. Loss details and balances are private.

Independent `npm run test:housing` verified the local prepayment and scheduled move, then ran the deployed LAN game through Week 15. The LAN case checked the Week 4 bill, partial Week 8 rent, a $50.50 arrears payment and identical receipt replay, eviction at the original deadline, the park campsite, private balances, and the next lease surcharge. A pending payment retained its amount and focus during emulated rotation. The shared-device, food, turn-based LAN, and simultaneous LAN regressions also passed. [Browser evidence](../tests/e2e/README.md)

## Stage 3 study and career

Bovine University offers all 44 V1 courses in six tracks. Tuition costs $60 on the first level. Prerequisites and study speed determine the time commitment. The Employment Office offers 20 roles across Poutine Palace, Dollarish, Box Factory, Cracker Factory and Hernia's Lumber. Work history and coursework affect hiring. A filed application takes two hours even if another player fills the opening first. A repeated request returns the original receipt and keeps the hours already charged.

Independent browser checks exercised tuition, prerequisites, a Box Factory hire and paid shift, promotion through work history, an ineligible application and LAN privacy. Core checks reached all four victory targets and verified coverage for the corrected contested application at the Employment Office and at Dollarish. [Browser evidence](../tests/e2e/README.md)

## Stage 3 finances

Trusty Dollars supports savings, seven listed stocks and one loan per player. The Library provides online payments and brokerage. Weekly savings earn 0.25%. Whole-share trades retain purchase basis, and scheduled loan payments use cash after rent. Shared weekly prices are visible to players while account activity and notices stay private.

Independent `npm run test:banking` passed on the local entry and the Docker HTTPS entry. It exercised deposit and withdrawal, trade validation, shared quotes, interest, loan terms and automatic payment, payoff, and retry after a lost response. A rules fixture also tested rent and loan payments competing for the same cash. [Browser evidence](../tests/e2e/README.md)

## Stage 3 Pawn Again and repair

Pawn Again offers shared used stock, permanent sales and private four-week pawn tickets based on the purchase price. Tickets can be redeemed through their due week. An expired item enters shared stock. Installed appliance breakdowns can reduce cold capacity. Automatic repair uses the remaining spending budget before spoilage. Players can pay for a manual repair at home.

Independent local and HTTPS checks covered reduced capacity, a private breakdown, manual repair, due-week redemption, expiry, and two players buying the same listed copy. Corrected Employment Office and Dollarish contention checks each confirmed one hire, a two-hour charge for each applicant, and unchanged cash and time on retry. [Browser evidence](../tests/e2e/README.md)

## Stage 3 phone, travel and special venues

Puber Eats and Sherwood Prime use separate phone and service requirements. Players can review tips and fees, prepay weekly food, cancel prepaid checkout, and receive packages on the next personal turn. The published browser checks covered a lost checkout response, reload, private next-week delivery, and delivery in the same game as a dedicated host display.

Players can choose a different destination while moving. Review holds the pawn at the current point, and confirmation applies one fare to the traveled route. Cancel resumes the original trip. The dedicated host can open a clean TV map using a read-only credential. Independent testing on the published HTTPS browser exercised touch and emulated rotation during the review, one confirmed redirect, live TV progress, and host moderation denied to the TV credential.

Cinemeh has the rotating film lineup. Please Wait General offers two consultations, and Lucky Strike offers dice, slots, and the buffet. Independent testing checked real-browser art against V1, a dice wager and exact retry, the complimentary buffet, and consultation privacy. The simultaneous and alternating-browser suites also passed on this build. [Browser evidence](../tests/e2e/README.md)

## Stage 3 full retail, travel modes, hiring and private week start

The catalog includes the 130 frozen retail records outside phone checkout, the five V1 phone sale rows across Wallymart and Best Buyish, all 20 rotating Threads costumes and all 20 film posters. All 150 retail and costume image paths matched the frozen V1 files by SHA-256. The shared catalog covers clothes, books, caffeine, food, appliances, gear, lottery packs and a newspaper. The job list includes 160 standard roles and five club roles. A complete match uses private victory targets for money, comfort, education and career. Its creator can choose the starting home, cash, transport profile and town seed.

The week start resolves package arrivals before weekend spending and automatic appliance repair. Cold spoilage precedes recurring food delivery. Seeded market changes, incidents and closures affect each seat consistently. The rules test for the Week 8 warehouse shutdown canceled a pending application and refunded a pending Prime order while permitting local Puber Eats. Browser QA also reached eviction and a replacement lease in Week 15 with weekend spending and the family assistance payment.

Independent local and LAN checks covered book study, home equipment use, free bicycle travel, scooter purchase retry, chauffeur hire and fare-aware fallback. The browser suite verified paid library and fee-free Smart applications, private scheduled decisions, online offer acceptance after reload, a remote rent payment, club cover and work with wages and tips. Developer rules tests exercise phone pawn and redemption, repair before spoilage, two players contesting a vacancy, and two seats buying one shared listing. [Browser evidence](../tests/e2e/README.md)

## Stage 4 browser release checks

The Docker release candidate passed all 10 baseline browser cases at the published HTTPS entry, including the local two-week desktop and touch flows, one-host/three-controller and six-controller simultaneous rooms, two-browser alternating turns, and portrait and music playback. Two independent CBC and setup cases verified custom opening cash and targets, a local victory, one-time private payouts, and a public story with private filing data omitted. The deployed education and application race passed again against rotating hiring, and the frozen V1 browser smoke passed. The shared rules suite passed 26 fixtures and the LAN restart suite checked private targets, durable receipts, and read-only display credentials. The container runs under the `fastlanefamily` project with `fastlanefamily_network` and `fastlanefamily_data`. The generated public CA verified the published TLS certificate. [Test commands and screenshots](../tests/e2e/README.md)

After adding the final grocery pack options, all three local regressions passed again on the published build. Independent touch checks in both modes preserved the four-meal, $48 review through rotation and charged it once. The LAN retry returned the same receipt and left the player's cash and stock intact. The host and the other player received no private stock data.

## Workplace and home computer controls

**Work for week** uses the remaining hours at the player's job in shifts of up to eight hours, including a partial final shift. Each shift retains its experience and injury roll. The action pays once and leaves the venue open for zero-time actions. Closing the venue settles the week. The desk computer opens the four V1 services from the apartment. A warehouse closure blocks orders while the computer still supports hiring and banking. The shared rules test also verified that breaking the computer removes access.

Run `npm run test:work-computer` for the source comparison and independent browser check. The desktop LAN case verified the saved shift durations, identical wage receipt replay, and a private $12.50 home deposit. The local case checked the end-of-time cue, buying a meal at zero hours, and the next seat's private Ready screen. The full core suite passed 29 tests. [Browser QA commands](../tests/e2e/README.md)

All four workplace and apartment checks passed at the published HTTPS entry. The touch check tapped the desk at 390 × 844, rotated with Job Applications open, and returned through the same computer menu at 844 × 390. Local and alternating-LAN baselines and the server restart check also passed. The browser checks navigated the home ordering and job menus and completed a bank deposit. Completing a Prime order or job application from the new home menu remains unverified in the browser.

## Better job alerts and relaxation

Better job alerts on a service phone show up to three qualified openings that pay more than the player's current job. Applying removes the pending role from the list. The preference stays with the phone through upgrades, pawn and redemption, and service interruptions. It starts off and suggestions stay private to the active player.

Regular Relax uses up to eight hours at either park or the player's own powered apartment. The full-week action uses all remaining time, including a partial block. Both award two Happiness per eight hours, prorated to the time used. West End Park rolls independently for each block, with a 25% chance of a $20 loss limited by cash on hand. The prior-week recap shows any loss. The venue stays open when the timer reaches zero, and closing it settles the week.

All three cases in `npm run test:alerts-relax` passed for the frozen V1 comparison and the published local and simultaneous LAN browser entries. The LAN case verified private alerts after reload, two seeded $20 mugging losses, and one-time relaxation and settlement on replay. The 31 shared rules checks and SQLite restart check passed. Set both `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published HTTPS entry to repeat the browser checks. [Browser QA commands](../tests/e2e/README.md)

The published build also passed eight local and LAN regression cases and both presentation cases. These covered touch and rotation, the three-controller simultaneous room, two-browser alternating turns, application time for both applicants to a contested opening, selected portraits, and venue music. The frozen V1 browser check passed again and its 697 checksums matched.

## City building targets and district road signs

Building hit areas use the frozen VGA lot geometry on the city map and all six district maps. Roads and pawns keep their existing anchors. Compact screens show the city artwork with a district selector for more space and readable building labels. District road signs follow the connected roads in the V1 reference and use the V2 camera behavior, preserving the venue and private state while changing the view. The dedicated host and TV retain the public map.

Independent QA passed all three cases in `npm run test:map-destinations` on the published build. Both buildings opened the correct travel review on desktop and emulated phone touch. Rotation preserved the pending fare. District signs left the open Dollarish shop and its selected item in place. The simultaneous controller reached Gated Community and the host map showed the arrival without exposing private details. Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game to repeat the checks.

Eleven published browser regressions passed across local, alternating and simultaneous play, including TV display, redirects, portraits and music. All 31 shared rules checks passed. The frozen snapshot matched all 697 checksums.

## Private weekend story and spending recap

Starting in Week 2, the active player sees **What You Did This Weekend**, with the original story, its scene, and a separate spending amount. Stories without a named scene use the V1 Riverside Park fallback. The original music plays while the card is first visible. Closing the card leaves other notices available. **Previous Week Recap** itemizes the amount already charged, including $0.00 for a free weekend.

V1 requires Continue before play. V2 shows the weekend card alongside the active player's map controls and keeps the existing turn-entry flow. A refreshed LAN browser can show the same story again from the saved outcome.

Independent QA passed all three cases in `npm run test:weekend` on the published entry. Chrome played the frozen MP3 and showed matching scene PNGs for paid and free outcomes. The two LAN controllers saw different charges and retained their own balances across reload and replay. The host received the public protest but no weekend story, audio or spending. All 32 shared rules checks and the SQLite restart check passed. [Browser QA commands](../tests/e2e/README.md)

Local and LAN regressions passed for map controls, alternating turns, simultaneous play, portraits, music, deliveries, retail and housing. The housing browser case now applies again after the existing attendance dismissal and verifies arrears and eviction through Week 15. Three older local cases used loopback HTTP for their test run. The published HTTPS endpoint passed its certificate and health checks.

## Private rent and time-loss notices

**Rent Is Due** shows the current lease amount, any overdue balance on that lease, and its end-of-week collection timing. Prepayment updates the due date immediately. **Hours Lost** lists time already deducted for missed meals, item penalties, club fatigue, neighborhood delays and earlier actions, with any remaining carryover. Older saves can still explain an aggregate penalty even when its original reasons were never recorded.

Both cards use the frozen V1 art and sound effects. Players can dismiss either card independently or keep playing with the notices open. The V2 stack shares the map with the active player’s controls, while the V1 turn-start dialog required Continue between notices.

The three cases in `npm run test:turn-start-notices` passed on the published game. Local Chrome checked the separate 30-hour item and six-hour hunger rows, reachability after rotation, exact art and cue bytes, and handoff privacy. In LAN play the $1,120.00 notice left cash unchanged across reload, and Week 4 settlement posted the charge once with the next due date in Week 8. The prepaid seat had no Week 4 reminder or rent charge. The host received neither controller's time-loss details. The 35 rules tests include civic and club deductions, older saves, and remaining carryover at zero hours. [Browser QA commands](../tests/e2e/README.md)

Fourteen additional browser regressions passed on the published build, including both LAN play styles, portrait and music controls, the weekend story, and arrears and eviction through Week 15. The SQLite restart check passed. The browser covered touch through emulation. Multiweek time carryover was checked in the shared rules suite.

## Private employment, chauffeur and lottery results

**Employment** groups the player's application decisions, watched openings, expired offers, attendance and workplace changes. The first update determines the illustration, with Employment Office art as the fallback. Attendance includes the hours worked, required hours and the next review week when applicable. Older saves with queued text carry those messages into the card. Already-started weeks with only older generic messages keep them in Personal updates.

**Chauffeur Unavailable** shows the original V1 illustration when a saved chauffeur preference cannot renew. The travel review shows the actual fallback and its fare. **You Won the Lottery!** shows the player's selected portrait, original sound cue, gross prize, pack count and pack cost. A zero payout appears in Personal updates. The recap records prizes in the payout week. Reduced motion removes the falling banknotes, and players dismiss each card independently.

Independent `npm run test:employment-notices` passed three checks on the published game. Chrome verified an application decision, offer expiry, attendance progress and its review week, a failed chauffeur renewal, and the subsequent rideshare quote. Reload preserved the owner's notices and balance. The host and other player received none of those notices. The targeted hiring, chauffeur, and portrait and music regressions also passed, including job application time for both contenders.

Independent `npm run test:lottery` passed three checks on the combined build. Both modes used a real Corner Stop checkout. The LAN case replayed a $100.00 purchase, then reloaded after one $50.00 payout. The second controller received a zero result, and the host received no prize details or sound. Chrome verified the selected portrait, the original cue, reduced motion and the private recap. Older paid weeks that did not track prizes keep their existing recap. [Browser QA commands](../tests/e2e/README.md)

Fourteen combined-build browser regressions passed across local, alternating and simultaneous play, including the earlier weekend, rent and hours cards. All 37 shared rules checks and the SQLite restart check passed. The frozen reference matched all 697 checksums. The Employment Office fallback artwork was checked against the reference file. The notice browser suite used workplaces with their own artwork.

## Previous Week Recap

The shared private recap shows cash, purchases, fares, wages, hours worked, and where the player ended the week. It records the meal target, storage and rent arrears as they stood at settlement. It separates the effect of meals on Health from the full settlement change. Tuition, delivery refunds, interest and casino results appear when recorded. Tips are identified as part of wages. Older recaps show the details they saved, including the meal count when the old target is unavailable.

All 39 rules checks and the SQLite restart check passed, along with 15 published browser regressions across shared-device, alternating and simultaneous play. The housing case reached Week 15. The rules suite verifies the en-route recap when travel uses the last available hours before the destination.

Independent `npm run test:week-recap` passed the frozen-source check and both published browser cases. Chrome showed 1/2 meals, eight hours worked, the settled Health change, and cold storage of 2/2 after the current week rose to 1/4. The simultaneous owner's recap survived reload and stayed off the dedicated host's UI, HTTP and WebSocket views. The focused browser scenarios covered savings interest and common transaction rows. They did not exercise every optional ledger row or use physical devices. [Browser QA commands](../tests/e2e/README.md)

## Work injuries and delivery records in the recap

The week’s recap preserves each ordinary shift injury, the job and venue, and the actual Health lost. The Puber Eats and Package refunds rows show their own amounts in the week of the refund. A courier refusal is recorded on the failed order’s week. The notice carried into the next week leaves that week’s count alone. Legacy refunds without a recorded category stay in the combined Delivery refunds row.

The rules tests cover the seeded Box Factory paper cut, refusal followed by a next-week reminder, a canceled weekly meal plan, and a single week with both an address-change package refund and a food refund. All 41 shared rules checks and the SQLite restart check passed.

Independent `npm run test:recap-incidents` passed the V1 comparison and three published Chrome cases. Box Factory showed two Health points lost from the paper cut. A Week 4 move and meal cancellation left one $129.00 package refund and one $32.30 Puber Eats refund. In LAN play one courier refusal remained one missed meal after command replay and the following week's reload. The host and other controller had no access to the owner's recap details. Fourteen additional work, delivery, recap and LAN browser regressions passed. The frozen reference matched all 697 checksums. [Browser QA commands](../tests/e2e/README.md)

## Classic setup, venue behavior and the completion audit

Classic V1 starts unemployed with the Basic phone and offers the selected demo road event. From Week 2, the shared rules require each player to acknowledge their own private start before acting. Guided start is the compatible default. Purchased newspapers open inside the map using a committed headline, the CBC masthead, and the original quiet-paper illustration when applicable. The paper adds one private receipt and closes back to the venue.

Garbage uses venue-specific odds and food, can cause lasting Health damage, and counts a successful find as a meal. Please Wait General has separate consultation dialogue and priced treatment or advice. A new lease locks the market quote. Market conditions also update savings rates and new-loan offers, while signed loans carry their contract rate. Lending uses recorded shift pay, including tips, and estimates only older work records that lack paid amounts.

Game Settings are device-scoped for motion, greetings, opening map, optional details, free-trip confirmation and read-only diagnostics. Paid travel and redirects use explicit review. CBC hiring penalty is selected at match creation. The apartment displays its resident’s books and owned computer and TV. The Bare Necessities stage uses frozen V1 costumes, idle poses and the paid-relax flourish. The flourish starts at rest and returns to idle. Reduced motion shows the resting pose. Venue greetings and purchase quips use the frozen authored lines.

The venue matrix opened all 34 venues through the published map and checked browser image decoding and in-map bounds on desktop, at 390 and 320 pixels wide in portrait, and at 844 and 640 pixels wide in short landscape. All 130 imported retail artwork mappings matched the frozen source bytes. Independent browser checks covered private Classic acknowledgments, purchased newspapers, settings, hospital and garbage outcomes, and locked lease prices. The original V1 snapshot verified all 697 checksums with no missing browser resources. Detailed actions, rotating inventory states, and different audio sequences still have varying levels of browser coverage.

A dedicated-host LAN check paused the controller's JavaScript with Chrome's debugger during a two-hour trip. The host showed arrival while the controller timer stood still. Server state, reload and replay retained one $11.00 fare and one time debit, and the controller's recap showed the same fare. [Browser QA commands](../tests/e2e/README.md)

The shared rules suite passed 46 checks, including the Box Factory, Cracker Factory and Hernia’s Lumber promotion thresholds, course requirements, and food experience waiver. Independently, the Employment Office browser case completed a contested hire and checked that both applicants spent two hours. The winner worked an eight-hour shift for $82.00. Replayed applications left each player's hours unchanged.

The final production bundle passed all 80 cases in the browser suites, including their source comparisons. The deployed LAN cases used the published HTTPS entry, and older local cases used the same bundle over loopback. The final reruns covered the paid shift history field and touch travel after the controller finished closing a venue. The type check, production bundle, and SQLite restart test also passed. `/healthz` passed with the deployment CA after the final update.

## Career plan, rotating venues, and display recovery

The Employment Office can save or replace a private career target. Bovine University shows required courses and prerequisites, suggested electives and degree credits, experience requirements, remaining tuition, and estimated study time. Choosing a target or clearing it costs no cash or hours. Studying uses the usual quote and confirmation. The estimate reflects the study-time setting, progress, owned study books, and current tuition. This release initially provided planning at the Employment Office. The additional milestone wave extends it to remote listings.

Cinemeh now shows the five shared weekly titles and ticket prices on every controller. The approved V2 plan uses a shared program, while the frozen V1 source cached its program per player. The idle poster cycles, a selected film pins its poster, and a garbage result shows only the garbage can. Threads was checked across a week boundary, including stock, preview, a rotated touch checkout, and private Ready handoff. Dollarish and Corner Stop use six byte-identical V1 storefront textures with the existing opaque purchase receipt.

The clean TV display resumes polling and pawn animation after a persisted page restore. A LAN controller refreshes its authorized snapshot when the page becomes visible, the browser restores it, or the browser reports that the network is back. A pending redirect stays in review through that refresh. The browser fixture exercised page transition and network-return events. The separate debugger test held controller JavaScript paused during a paid trip. [Browser QA commands](../tests/e2e/README.md)

Independent QA passed seven career-plan and rotating-venue cases on the published HTTPS entry. The Junior Programmer plan updated from $240.00 and 112 hours to $180.00 and 104 hours after one study level. The owner's plan survived LAN reload, and the host and other controller had no plan data. The published build also passed the five-size venue sweep and the TV, redirect, and paid-travel resume checks. All 48 rules checks passed, the SQLite restart fixture passed, and the frozen V1 entry matched 697 checksums again.

## Twenty additional milestones

The next wave adds remote career planning, employer search, the Employment Office education record, casino reveals, and new or restored venue presentation. It also verifies the apartment computer, retail and residence transactions, linked room and week boundaries, downloaded host recovery, and browser input and TV composition. [Milestone checklist](NEXT-20-MILESTONES.md)

## Next 100 milestones

The first published batch added private map shortcuts, checkout quantities, phone scores, holdings, delivery menus, education and job hints, and itemized private weekly records. Independent HTTPS checks passed 15 cases across navigation, phone scores, holdings, retail and delivery, plus two Threads cases. The cinema regression used two consecutive public programs and separate player purchases. Firefox 161.0.1 ran the published map trip through portrait and landscape. The frozen reference returned 697 matching checksums with zero missing resources and zero browser errors. [Milestone record](NEXT-100-MILESTONES.md)

Later builds restored ten venue finishes and added timestamped public routes and progress on the host and TV. Six controllers clustered at Dollarish, and two later departed on routes independently. Both valid applicants for one vacancy used two hours. Keyboard Ready and alternating LAN state announce the active seat, travel and purchase or learning reviews manage focus, and the Library separates rent payments from brokerage. Chrome accessibility-tree, native audio, room and draft reflow checks exercised the real entry. [Browser QA commands](../tests/e2e/README.md)

The shared suite passed 123 checks and the LAN protocol passed eight. The latter includes a held redirect across restart, a removed seat rejected during a hold, one retried share order, private startup for a settled offline player, and restoration of an isolated SQLite checkpoint. Type checking and the production build passed. The HTTPS health check passed with the deployment CA. The dedicated container remains `FastLaneFamily` under Compose project `fastlanefamily` with `fastlanefamily_network` and `fastlanefamily_data`. [Docker launch instructions](../deploy/docker/README.md)

## Weekly start, hiring, and lease continuation

The Employment Office and online job listings distinguish hiring freezes, venue closures, and unavailable vacancies. Dollarish quick apply now follows the same hiring rules. Seven new shared fixtures checked the seeded market freeze and targeted scandal across all three play modes and the Stockroom Clerk reopening. Independent staging QA passed six browser checks, including a live contested hire where both applicants spent two hours and replay applied no extra charge.

The Dollarish quick-apply path described here was retired in the [V1 hiring channel correction](V1-PARITY-CLOSEOUT.md#employment-application-locations).

The compound Ready scenario used real purchases and delivery orders before the seeded lottery payout, weekend charge, repair and spoilage. The browser displayed one owner-only notice group and the final cash and inventory matched the shared fixture. The lease scenario used the actual apartment desk and the phone at another venue. After the restart, $70.00 of old arrears and the Week 20 due date persisted. Replaying the committed payments returned the original private receipts. [Browser QA commands](../tests/e2e/README.md)

The new version passed the deployed HTTPS health check. The compound start and employment browser cases passed again on the published game, and the lease case passed against a fresh disposable authority using the same build. All 130 shared rules checks and eight LAN protocol checks passed. The frozen V1 browser ran with 697 matching checksums and no missing resources or browser errors.

## Differences and verification still open

- Guided start defaults to the earlier V2 Crew Member placement and introductory rideshare access. Hardware restrictions apply after a player upgrades or loses a service phone. Week 2 with seed 42 reproduces the first milestone's Main Street protest. Classic V1 groups the private weekly updates into one Start Week acknowledgment. V2 uses deterministic outcomes, timed redirect reviews, and at most one public CBC story each week.
- V2 puts the one-, two-, and four-meal Market Staples options in the Knechtel's purchase confirmation. Online application decisions use a seeded due week, and Threads stock avoids repeating the previous scheduled rotation.
- The [frozen VGA parity closeout](V1-PARITY-CLOSEOUT.md) tracks the final venue, rotating stock, and audio comparison. Physical iOS Safari, Android Chrome, tablet and TV sessions, Wi-Fi trust, device sleep and physical rotation still need devices. The browser tests use isolated desktop Chrome contexts and emulated touch.

