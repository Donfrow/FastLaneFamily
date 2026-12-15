# FastLaneFamily’s next 100 milestones

This queue follows the 20 verified software milestones in [the previous checklist](NEXT-20-MILESTONES.md). It extends the original approved release scope using the [frozen V1 building standard](../reference/v1/SHOP-INTERFACE.md), [gameplay plan](GAMEPLAY.md), [system rules](SYSTEMS-AND-ITEMS.md), [room architecture](ARCHITECTURE.md), and [QA plan](IMPLEMENTATION-AND-QA.md). Existing coverage and accepted V2 differences are recorded in [milestone evidence](MILESTONE-EVIDENCE.md).

**Build** means the audit found a specific missing interaction or presentation. **Verify** means the contract exists or needs a comparison and stronger evidence. The status record below identifies implementation and specific acceptance evidence. The published or staged browser entry supplies integrated gameplay evidence. Shared fixtures supply exact rules evidence where a browser test would otherwise depend on chance.

The primary agent dispatches work in these groups, with one writer per module at a time and a separate QA owner. Shared rules apply to the local browser, alternating LAN, and simultaneous LAN. Shared-device Ready and LAN public/private projection checks apply when the work changes player information. Preserve existing device, seat, and match settings scope. For changes to a venue, hand its owner and QA the frozen building standard and verify applicable map containment, pointer and keyboard operation, artwork, focus, and purchase feedback.

## A. High-priority gameplay gaps

The primary agent owns map routing and the phone scores. The Programmer owns the university view and then brokerage presentation. Statistics and Math owns frozen price and quantity examples. The QA Tester checks the normal browser interaction after integration. Sequence the map changes together. Deliver the course filter and stock holdings independently.

| ID | Deliverable | Acceptance |
|---|---|---|
| N01 | Build private work, home, and university map shortcuts | Open a standard route review from each. Mark only the active player’s workplace on the controller. Unemployed and already-at-destination states read correctly. Ready, a waiting controller, and TV expose no private shortcuts or workplace badge. [V1 travel](../reference/v1/fewsters-travel.js) |
| N02 | Build the nearest fast-food shortcut | Choose from Poutine Palace and Tom Hurtin’s using current reachable distance, including the position on a trip. Verify closure, a canceled redirect, and one settled fare through the existing review. [V1 travel](../reference/v1/fewsters-travel.js) |
| N03 | Build eligible in-store quantity checkout | Buy three eligible canned goods or two eligible appliances in one review and receipt. Check total, individual purchase basis, installed versus spare copies, pantry limit and stale quote. Single-purchase offers stay single. [V1 purchase flow](../reference/v1/fewsters-commerce.js) |
| N04 | Build Bovine’s In Progress category | A course appears after its first level, remains studyable there, and moves to Completed at its final level. Empty and completed states stay distinct through rotation and reload. [V1 course catalog](../reference/v1/fewsters-commerce.js) |
| N05 | Build the private CBC News notice | Preserve event provenance and the original scene/cue for a private retraction or employer story. Compensation displays once, retains its committed amount after reload, and stays off public views. [V1 turn start](../reference/v1/fewsters-turn-start.js) |
| N06 | Build the illustrated Missed Deliveries notice | A committed missed meal and package outcome appear under their proper headings with the warehouse scene. The following week preserves the previous count and any service-specific refund without a second charge or credit. [V1 turn start](../reference/v1/fewsters-turn-start.js) |
| N07 | Build brokerage Holdings | The private book and market values show two held symbols, quantities, per-share quote, totals, and an empty state. Returning to quotes preserves the location and never trades. [V1 banking](../reference/v1/fewsters-bank-ui.js) |
| N08 | Build weekly quote movement | Show signed change from the previous prepared quote on the exchange and indicate a Week 1 baseline. Verify the same values at the branch and through brokerage on two seats and after restart. [V1 banking](../reference/v1/fewsters-bank-ui.js) |
| N09 | Build phone victory detail | Show each target’s met state, job and route link, Net Worth, Happiness and Health. Compare cash, shares, eligible belongings, debt, housing modifier and tier to the shared calculation. Basic and inactive working phones can read stats. Damage or a dead battery hides them. [V1 scores](../reference/v1/fewsters-match.js) |
| N10 | Build Puber Eats search | Match item and vendor names case-insensitively and honor frozen wildcard behavior. Changing the result set clears an incompatible selection. Cash, timers and stored category tips remain unchanged by searching. [V1 food delivery](../reference/v1/fewsters-food-delivery.js) |

## B. Catalog discovery and career planning

The Programmer owns `delivery-view.ts`, `career-view.ts` and `hiring-view.ts`, in separate dispatches by module. The Writer supplies frozen descriptions when present. Architect and Statistics and Math join only where a required private projection or calculation is absent. QA uses the real stores, phone, library and desk.

| ID | Deliverable | Acceptance |
|---|---|---|
| N11 | Build Prime category filters | Switch among the frozen phone, bicycle/scooter, TV/computer, appliance, and other gear groupings. A filtered selection has the same delivered quote as All through phone and computer. [V1 Prime](../reference/v1/fewsters-prime-delivery.js) |
| N12 | Build address-specific Prime terms | Show destination, next delivery week, fee and applicable slum/park risk before confirmation. The amount and address in the saved order agree with the quote. The comprehensive-info setting governs optional detail. [V1 Prime](../reference/v1/fewsters-prime-delivery.js) |
| N13 | Build per-product pending Prime counts | Display two paid copies of one SKU as two pending deliveries on the product. Buying a different SKU leaves that count intact. Arrival clears the right count and distinguishes delivered, damaged and lost copies. [V1 Prime](../reference/v1/fewsters-prime-delivery.js) |
| N14 | Build Puber Eats All menu with its proper tip category | Switch among the source categories and the All menu. A restaurant item, groceries and snacks retain independent saved tips and expected quote. All still permits the grocery serving selection. [V1 food delivery](../reference/v1/fewsters-food-delivery.js) |
| N15 | Build Office qualification hint control | Toggle the V1 hints without changing qualification or paying application time. Verify separate education and experience lines, expired offer details and the same result on a real submitted application. [V1 Office views](../reference/v1/fewsters-commerce.js) |
| N16 | Build career-plan course provenance | Identify the course required by a role, recursive prerequisites and suggested alternatives. Demonstrate an already completed prerequisite, a partially completed elective and an alternative course satisfying the target. [V1 plan](../reference/v1/fewsters-education.js) |
| N17 | Build career-plan experience explanation | Explain pooled versus recency-weighted progress using the role’s actual criteria and identify when multiple gates drive readiness. Verify a pooled role and a recency-weighted role against their application requirements. [V1 hiring](../reference/v1/fewsters-hiring.js) |
| N18 | Verify transit between saved plan and actual remote listing | From each eligible source follow the saved plan to Bovine, cancel one fare and commit another. Return to the same filtered listing after cancel. Replace the plan from a different source and verify the prior target is gone. |
| N19 | Verify Bovine education tree and nested prerequisites | On a two-prerequisite course, select a prerequisite and inspect its completion and the connecting paths. Study the reachable prerequisite in place and verify lines, scroll, eligibility and repeated tuition. [Frozen building standard](../reference/v1/SHOP-INTERFACE.md) |
| N20 | Verify offer and watch capacity | File applications, fill all five shared application/offer slots, and verify the sixth is blocked. Watch three jobs, trigger one reopening serial and remove it. Apply from the restored slot and reject a stale offer without another debit. [System rules](SYSTEMS-AND-ITEMS.md) |

## C. Private weekly accounting

The Programmer owns shared ledger events and `recap-view.ts`. Statistics and Math compares each total to the underlying transaction and frozen recap. Add fields only where the settled state lacks them. QA checks older saved recaps and unaffected neighboring rows, with empty and zero-amount handling. Group compatible rows into one implementation change where they share a source transaction.

| ID | Deliverable | Acceptance |
|---|---|---|
| N21 | Build weekly food versus other purchase accounting | Post a market-adjusted meal, food stock and an appliance. Explain their subtotals while preserving the existing total. Tuition appears once and legacy history still reads. [V1 recap](../reference/v1/fewsters-in-the-fast-lane-vga.html) |
| N22 | Build weekly Pawn Again accounting | Separate a sale or advance from redemption and identify the corresponding cash effect in the correct recap week. Cancellation and replay enter no new totals. |
| N23 | Build bank incident losses in the recap | Seed a bank loss, show the actual private cash/account effect and a separate reason. Exact balances match the committed outcome and the event remains private. |
| N24 | Build family assistance and found-cash reconciliation | A family gift and laundry bonus appear under their own labels in the credited week. Distinguish the amounts from wages, stock sales and wager winnings. |
| N25 | Build chauffeur and service spending detail | A paid weekly chauffeur renewal and paid phone repairs are distinguishable from rideshare fares and ordinary shopping. A free President renewal creates no extra expense. |
| N26 | Build book and course progress in recaps | List subjects studied, levels advanced and courses completed. Include one first paid level and one final level without charging tuition twice or changing the recorded completion week. |
| N27 | Build the caffeine study-savings row | Record committed minutes saved by caffeine separately from book savings. Previews and blocked study leave totals unchanged. The next recap starts at zero. |
| N28 | Build film attendance and Happiness details | Watch two films that week, distinguish their names and actual Happiness gain near 100, and keep concession spending and casino results separate. |
| N29 | Build spoilage and discard detail | Store then manually discard one item and spoil two different items on a later start. The correct recap distinguishes quantities and carries no duplicates from notices or manual replay. |
| N30 | Build club shift and dismissal detail | Record worked role, tips within total wages, fatigue carried forward, and any role dismissal. Verify an ordinary job in the same suite keeps its wording and payout semantics. |

## D. Private notice provenance and family economy

The Programmer and Writer share these batches by file boundary. The Architect preserves seat-scoped provenance and legacy compatibility on writes. QA checks the frozen themes and verifies the host, TV and waiting seat receive only shared events. Statistics and Math owns the numeric family-economy cases.

| ID | Deliverable | Acceptance |
|---|---|---|
| N31 | Build a private Health and Doctor start card | Feed it one source-backed lasting health warning and one treatment-related result. Use the frozen hospital backdrop. Verify timing around medical visits and that displaying the card changes no score. [V1 turn start](../reference/v1/fewsters-turn-start.js) |
| N32 | Build illustrated appliance repair feedback | Show one actual automatic repair with exact price, result and Discount Dave’s art. Confirm the repair takes place before cold spoilage and displays no charge merely for opening the card. |
| N33 | Build illustrated food spoilage feedback | Use the frozen spoilage backdrop and list which food quantities were lost and retained capacity. Reopen after reload and confirm the inventory is already settled. |
| N34 | Verify housing notice provenance | Compare unpaid current rent, a move, a lender installment after rent, and a park eviction. Check old debt retention and a private notice at the correct boundary for each. |
| N35 | Verify weekend event selection over cash thresholds | Use low cash, exactly the reserve, a normal balance and a balance above the capped basis. Verify allowable story tiers and cent rounding with deterministic draws and compare an actual browser receipt. |
| N36 | Verify order of weekly credits and spending | Seed packages, a gift or lottery win, weekend costs, repair, spoilage and recurring food in one start. Snapshot cash/inventory at each rule boundary and verify one notice group in the browser. |
| N37 | Verify Lasting Health through week and treatment | Establish a garbage or workplace injury cap, use vitamins, settle food recovery, and then pay for a doctor. Compare the cap, current score and follow-up notice with frozen limits. |
| N38 | Verify servings and diet weights | Feed Balanced, Standard, Indulgent and Risky meals in controlled order. Check full/half/quarter weights and shortage threshold, with Auto Eat on and off and cooking bonus once. |
| N39 | Verify specialty purchase time effects | Compare a cookie, cannabis and a non-penalty food purchase. Confirm increases to required meals and next-week hours occur on the right seat and are charged once through replay. |
| N40 | Verify study modifiers and tolerance | Compare three consecutive caffeinated weeks, cup strength, matching book and a caffeine-free recovery week. Confirm a failed study action leaves the sequence intact. |

## E. Travel, map and host visibility

The Architect owns route invariants with the Programmer and Statistics and Math. Travel presentation belongs to `trip-view.ts`, `map-view.ts` and the owning adapters. Test with existing map controls and public TV views. Split fixture ownership from browser code.

| ID | Deliverable | Acceptance |
|---|---|---|
| N41 | Verify exact-budget road settlement | Set available time to the route’s quoted duration. Compare the exact arrival, zero available time, and one settlement with a quote that ends just short. |
| N42 | Verify blocked route versus camera navigation | Force a district to have no legal route and open its map by camera. Destination review provides the reason while camera movement leaves money, time and position unchanged. |
| N43 | Verify genuinely mixed travel modes | Ride a paid route, redirect to a free route, and interrupt after a second change. Compare accrued distance and one base fare with frozen movement calculations. |
| N44 | Verify a stale redirect after expiry | Let the server expire a held quote and resume the original trip. Confirming or canceling the old ID cannot restart movement or create another debit. Test across a normal refresh. |
| N45 | Verify restart while a redirect is held | Restart the isolated development authority during the hold. Recover with the same hold ID and remaining deadline, then confirm once. If already expired, resume only the original route. |
| N46 | Verify bicycle fleet replacement | Ride enough to trigger wear, use a spare fleet copy and test the later depletion case. Confirm score valuation and health benefit track actual active distance. |
| N47 | Verify scooter failure and repair boundaries | Force a ridden scooter failure, compare unavailable route options, and pay repair at the eligible location. Reject repair without time and confirm the correct route is restored afterwards. |
| N48 | Verify chauffeur fallback under competing constraints | Compare working Smart, insufficient rideshare cash, scooter unavailable and eligible bike/walk. Select the fastest affordable mode under each case without mutating an unconfirmed choice. |
| N49 | Verify common-venue pawn clusters | Bring six seats to the same lot and move two away. Preserve visible pawns, name/seat access, route line and independent input on the host and clean TV. |
| N50 | Verify motion and announcements for public movement | Compare normal and reduced-motion host/TV through a trip, a hold and public protest. Readable progress and closure status agree with server timestamps and expose no private quote. |

## F. Employment and shared world consistency

Statistics and Math owns source-comparison cases. The Programmer fixes confirmed behavior in `career.ts`, `hiring.ts`, `hiring-market.ts`, `events.ts`, `club.ts` or `news.ts` in separate file ownership. The Architect reviews any proposal that would change approved role ownership, market behavior, or game balance before implementation.

| ID | Deliverable | Acceptance |
|---|---|---|
| N51 | Verify layoffs and reopening by role family | Seed one macroeconomic contraction and one independent scandal. Compare which roles are marked, which owners see notices, and when each seat can apply. Repeat the same week seed in another runtime. |
| N52 | Verify emergency transfer thresholds | Compare an eligible scandal opening, protected clinical opening and ordinary vacancy. Exercise recency’s 80-hour and 160-hour boundaries, related-role credit and education. |
| N53 | Verify tracked office pending results | Use a senior role requiring deferred review and two seats routed through different channels. Show private pending, accepted/declined and reopening outcomes, with the settled cost charged once. |
| N54 | Verify attendance protection and dismissal | Work one exact attendance-period minimum and miss it in two separate cases. Check a warning, cured warning, dismissal, and earliest new application date. |
| N55 | Verify work clothes lifetime and role limits | Compare intact, near-expiry and worn outfits through ordinary work and a more senior role. Record the exact worked bonus or restriction, with no hidden loss on canceled actions. |
| N56 | Verify hazardous shift outcomes through work modes | Compare an ordinary work shift and Work for Week with the same initial state. Ensure pay and credited history agree before injury, and the recap preserves each injury’s actual Health loss. |
| N57 | Verify club audition and temporary waiver | Compare qualified and conditional retail-experience applicants, one real paid club shift, and the role-specific standing or fatigue loss. Keep the comedy and prompts private. |
| N58 | Verify club cover lifetime and costume selection | Pay cover, switch auto/manual costume and check the picked tier’s tip effect. Leave and re-enter, then verify cover quote and motion behavior without reusing the old visit. |
| N59 | Verify office offer and public workplace closure alignment | Apply immediately before a qualifying workplace closes. Compare application notice, public map closure, earlier wages, and subsequent job availability. Test one case where the venue itself remains reachable. |
| N60 | Verify President and career scoring paths | Reach an actual President role through its job/course prerequisites. Confirm career score, complimentary travel service and job loss fallback. Cross-check one long promotion ladder against frozen definitions. |

## G. Venue presentation and content endurance

The Graphic Designer owns sourced image assets and venue-specific CSS, the Writer owns frozen copy comparisons, and the Programmer owns any broken interaction in the common shell. QA runs each family through storefront, chosen state and return to the map. Each row covers a different source obligation or venue family. Keep frozen originals when creating any derivative appearance.

| ID | Deliverable | Acceptance |
|---|---|---|
| N61 | Audit window variants beyond the three finished storefronts | Compare the remaining venue shells with their live map materials and record any exact frozen finishes that have source assets. Fix substantiated low-contrast states and compare the receipt at both narrow and wide sizes. |
| N62 | Verify retail asset transparency and catalog identity | For every registered offer, identify its venue, product artwork, source layout exception and alpha bounds. Compare same-named products at different storefronts and confirm matching paths in a real browser. |
| N63 | Verify supermarket pantry and cold previews | At Wallymart, Bulkco and Knechtel’s, exercise pantry, cold stock and large pack previews from every relevant category. Confirm receipt quantity, storage type, and refusal if a pantry pack would exceed capacity. |
| N64 | Verify electronics and appliance selection retention | At Best Buyish and Discount Dave’s compare equipment art and assessed capability across price tiers. Rotate with a pending review and return from Settings without selecting a different model. |
| N65 | Verify convenience and pharmacy selection states | At Corner Stop and Dollarish check edible, health and durable products. A garbage result must replace product art, then dismissal returns an eligible preview state. |
| N66 | Verify warm drink and social venue checkout | At High Ground, Tom Hurtin’s, BJ’s and Hops verify timed versus untimed drink actions and relevant purchase quips. Ensure the receipt reports the correct price even when motion or audio is disabled. |
| N67 | Verify film rotation across consecutive lineups | Compare at least two different shared weekly film programs on two controllers. Select a film, buy a concession, show an idle poster, display garbage, then visit again with poster identity intact. |
| N68 | Verify rotating Threads stock over a full schedule | Generate the source pool’s complete rotation and check exact artwork/price and out-of-stock behavior. Sample two weeks in the browser, including return from the club and selected costume ownership. |
| N69 | Verify speech registration across pose families | Check resting and 200-ms talking positions at wide and narrow widths for forward, tilted and shallow-turn portraits. Inspect lip alignment and confirm greeting expiry, dismiss, and reduced-motion cutoff. |
| N70 | Verify worker fallback over a work/removal boundary | In a simultaneous visit show the default clerk, paid worker, then default after work eligibility disappears. Confirm portrait origin and backdrop node stay intact. Compare a procedural and a frozen appearance. |

## H. Financing, housing, ownership and delivery interaction

Statistics and Math owns cent rounding and per-copy state scenarios. The Programmer handles one service module per assignment. The QA Tester exercises the relevant existing real payment or repair path and verifies the following week’s state with the correct seat.

| ID | Deliverable | Acceptance |
|---|---|---|
| N71 | Verify weighted loan limit after mixed work | Compare recent ordinary wages, shorter shift, paid tips and a legacy prior record. Offer matches the recorded-week rule. After acceptance, future market changes leave the signed rate intact. |
| N72 | Verify nontrivial share cost-basis allocation | Buy a symbol in separate weeks at distinct quotes, sell part, and compare the rounded remaining basis and net worth. A quote refresh between review and confirmation cannot duplicate a sale. |
| N73 | Verify online payment surface access | Compare at-home powered computer, library, damaged computer and no device. Each channel exposes the authorized banking options only, with one rent prepay or deposit applied to the same account. |
| N74 | Verify partial catch-up payment and renewal | Accrue old debt and new rent, pay an amount spanning them, and prepay one period. Check remaining debt and exact due week at desk, phone and after restart. |
| N75 | Verify occupied-home visitor lease quote | Visit another player's unit, compare exterior and available public rental offer to source, and make a real move before its deadline. No visitor learns contents, balance or prior occupants’ obligations. |
| N76 | Verify several copies of the same appliance after movement | Install one model, retain working/damaged spares, move to park and then into a powered home. Verify highest-tier scene depiction, actual installed capacity and each copy’s retained state. |
| N77 | Verify pawn quote precisely at ticket expiry | Redeem at the allowed final week in one game. Let a matched ticket expire in another and race the released listing from two controllers. Credit only the successful eligible buyer. |
| N78 | Verify phone life, screen repair and plan state | Let the Flip battery expire, crack an eligible Smart in a distinct case, and miss renewal independently. Repairs restore only the affected features. Offline statistics and deliveries observe their separate conditions. |
| N79 | Verify per-copy package recovery | Use known seed edges for slum appliance theft, damage and intact arrival, plus park theft and move-induced refund. Inspect automatic installation versus spare and repair a damaged item through the normal menu. |
| N80 | Verify market closure across commerce channels | Force fulfillment closure with existing packages, open job applications and food delivery. Refund eligible Prime orders once. Preserve local shopping and Puber Eats where the source permits them. |

## I. LAN resilience, privacy and moderation

The Architect owns contracts and the Programmer handles server or client fixes. QA uses separate role contexts and the real entry where practical, with server fixtures for precise ordering or restart timing. These targets extend the verified admission, host recovery, and weekly barrier checks with additional observable cases.

| ID | Deliverable | Acceptance |
|---|---|---|
| N81 | Verify full-payload privacy after multiple private systems | In one room trigger a plan, bank holding, housing change, purchase and employment result. Inspect host and display HTTP, live messages, DOM and audio before and after reconnect for those seat-specific fields. |
| N82 | Verify connection grace boundaries on a live held seat | Restore the same seat just before lease expiry, then cross expiry separately. Show explicit dropped-seat selection or approved recovery only after the boundary. Preserve pending actions and reject the previous credential after replacement. |
| N83 | Verify host handoff while a controller has pending work | Recover a host during a private pending quote and an active public event. Controllers keep actions and the TV map continues. Confirmed moderation names the correct seat after the host transition. |
| N84 | Verify acceptance race for a scarce senior offer | Run two different eligible seat acceptances at one vacancy version. Preserve original filing costs. Exactly one hire, one new version, and private receipts survive reconnect and replay. |
| N85 | Verify seat removal during a held redirect | Remove a connected seat with a pending held quote. The old controller loses access, no delayed action commits, and authorized public roster and map advance once without its pawn. |
| N86 | Verify lost reply across online financial commands | Drop the HTTP response for a private share purchase or early loan payment after commit. Retry the same command ID, confirm quote version advances once, and reload to the exact booked account. |
| N87 | Verify simultaneous turn-start effects when a player is offline | Disconnect a seat after it settles and roll over as the last connected peer finishes. Compare each controller’s private start with the persisted seat state. The returning player sees its own start once. |
| N88 | Verify alternating creator retains power in a waiting turn | The creator can use room controls while the peer owns the active turn. Confirm and cancel a named kick across small viewport layouts. Reject peer moderation and keep private actions scoped. |
| N89 | Verify stale connection recovery after an authority restart | Connect a controller and a read-only display, restart the test authority, recover both scopes, and reject pre-restart connection activity. Preserve the active player’s verified balance, time and replay record. |
| N90 | Verify display continuity over multiple week boundaries | A standalone TV displays a quiet week, headline, protest and final standings while a host reconnects. Refresh during briefing and compare timing truth with the authoritative public snapshot. |

## J. Cross-mode release and software accessibility

QA leads coverage. The Programmer fixes validated issues inside the current layout and supported browser modes. The Project Manager records browser builds, environments, physical limits and remaining differences in release evidence. These are software gates that can run with staged or published browsers, with additional hardware checks tracked separately.

| ID | Deliverable | Acceptance |
|---|---|---|
| N91 | Verify six-seat shared-device identity over a full round | Use six distinct appearances and per-seat costs. After each Ready privacy boundary, keyboard activation opens only the incoming seat. Repeat after rollover and compare actual seat order. |
| N92 | Verify local and LAN command parity with one seed | Run identical eligible purchase, earnings, study and settlement actions through real local and LAN entry paths. Compare authoritative observable totals after discounting only documented mode differences. |
| N93 | Verify keyboard-only end-to-end service workflow | Using keyboard for map, venue, service review and dismissal, buy a meal, study a course and close a room. Focus stays on reachable controls and restores after closing each nested review. |
| N94 | Verify screen-reader semantics in a browser accessibility tree | Check active/waiting/Ready names, dialog labeling and current/live state, touch-sized equivalent controls and private data removal. Record tested browser accessibility snapshots. |
| N95 | Verify higher page zoom and browser text resizing | At 200% desktop zoom and a narrow unzoomed view, activate exposed destinations, End Week, venue close, and pending-review controls. No necessary content or action is clipped. |
| N96 | Verify sound category toggles during transitions | Play original music and distinct effects, disable one category, then travel and hand off. Verify briefings, receipts and start cues obey their scope and no prior player's audio bleeds through. |
| N97 | Verify a third browser engine | Use the installed Mozilla Firefox browser or an available WebKit runtime. Test map hit areas, safe dialog bounds and hosted HTTPS behavior in that engine and record its version. |
| N98 | Verify viewport shrink with multiple numeric drafts | Simulate a keyboard-sized viewport while editing a casino wager, bank value, and delivery tip on two viewports. First-tap navigation commits the intended edit, and deliberate cancellation remains free. |
| N99 | Verify isolated upgrade and rollback rehearsal | Use an isolated loopback process and temporary database to advance a room, restart on the new build and restore the tested prior snapshot. Compare schema and receipts. Check approved Compose resource identities and untouched existing resources before a production rollout. |
| N100 | Deliver the combined parity release record | Re-run the frozen checksum, shared rules, protocol and critical real-entry browser suites. Record designed differences, exact deployment check, scope actually completed, and suspected bugs awaiting reproduction as distinct from passing checks. |

## Implementation and acceptance record

| Milestones | Evidence recorded |
|---|---|
| N01–N14 | Published map shortcuts, active workplace marker, retail quantities, university In Progress, private CBC and delivery cards, brokerage holdings and movement, phone scores, Puber search and category tips, Prime filters, risks and pending quantities. Independent HTTPS QA passed navigation, phone stats, quantity, holdings and delivery. Local and LAN browser tests covered course progress, CBC notice privacy and delivery history. |
| N15–N19 | Published qualification hints, course provenance and experience explanations, plus travel from a saved plan and university prerequisite inspection. The actual apartment desk kept its filtered listing after a canceled university quote. Career and education browser suites exercised private plans and paid progress. |
| N20 | Shared fixtures filled all five offer/application slots and all three watch slots, exercised reopening alerts, and checked a stale decision costs nothing. |
| N21–N33 | Published detailed weekly accounting and three illustrated private start notices for health, repairs and spoilage. Exact committed totals, replay, legacy recap compatibility, and notice amounts are covered by shared fixtures. Browser tests covered food and other purchase subtotals, study progress, paid doctor treatment, and the private incident recap. |
| N34–N41 | Shared fixtures cover private rent, debt and eviction, the family aid eligibility boundary after banking, lasting injury and doctor recovery, meal weighting, Auto Eat, specialty purchases, caffeine tolerance and exact walking budget. The weekend suite checks its receipt, cash, original cue and privacy in real browsers. One ordinary browser playthrough combined package receipt, a $100.00 lottery prize, a $7.87 weekend charge, an $11.25 repair, spoilage and prepaid groceries. The owner saw one private notice group and finished the start with $130.08. The other seat kept $700.00. |
| N42 | The real game shows the seeded warehouse picket. A staged browser using an isolated full district closure also verified there was no legal route, travel was disabled and changing camera neither sent an action nor moved the pawn. |
| N43 | A redirect currently retains its travel mode and one base fare, matching frozen V1. Switching modes before the trip settles would extend those rules. The mixed-mode scenario remains open. |
| N44–N45 | The isolated authority expired a hold and rejected both old buttons. A process restart preserved two held offers, then one was canceled and the other confirmed and settled once. Browser redirect coverage separately exercises normal controller refresh. |
| N46–N50 | Seeded real commands exercised bike spares, final fleet repair, scooter breakdown and recovery, and chauffeur fallback. The release records fleet repair costs and scooter hardship. A real six-seat LAN test showed six distinct pawns at Dollarish, then route lines and separate arrivals for two departing players. Host and TV gained stepwise travel and hold status, with a visible road count and polite announcements. The stage passed the live redirect browser test and a timed public view comparison with normal and reduced motion. |
| N51 | Pinned market contraction and targeted scandal across shared-device, alternating LAN, and simultaneous LAN rules, including the affected player's private notice, the unaffected role, and reopening. Chrome confirmed owner-only layoff notice, the Week 5 deadline in the Office and Library, and the actual Week 6 rehire. A separate Stockroom Clerk fixture verified that Dollarish quick apply follows the freeze. |
| N52, N54, N56 | Rules evidence covers emergency and clinical transfer thresholds and attendance. Shared shift batching and the browser injury recap both passed. |
| N53, N84 | Actual deferred office filings reserve one contender by weekly priority. Separate online filings can produce two valid offers. Both acceptance orders produced one hire and one vacancy revision with the original time and fees intact. Reopening was announced once. |
| N55, N57–N58 | Shared commands exercised outfit wear and senior job constraints, waived and denied auditions, paid shifts and fatigue, and chosen versus automatic costume tips. Paid cover now stays active when an interrupted trip leaves the player at the club. |
| N59–N60 | Seeded real commands matched prior wages, canceled applications, closed work and a venue still reachable by an alternate route. Seven Bank roles matched frozen data. With prior CFO work and coursework seeded, actual commands exercised President hiring, Career 100, complimentary travel, attendance dismissal and paid fallback. |
| N61–N62, N67–N68 | The catalog audit compared all 155 registered offer and costume images to frozen bytes and alpha bounds. Distinct same-name items decoded in the browser. The published cinema and Threads checks exercised consecutive weeks, private purchases, returns and art. The release has ten restored venue finishes that passed a separate browser check at wide and narrow sizes. |
| N63–N65 | Independent browser checks opened 16 grocery products, 15 appliance and three phone models, and two convenience stores. Purchases confirmed quantities, storage, pantry refusal and focus through rotation. Appliance breakdown odds and the cooking bonus follow Show stat info. Vitamin previews matched the actual Health gain in both stores, and dismissing garbage restored the selected art. |
| N66 | Chrome purchased untimed drinks at High Ground, Tom Hurtin’s and Hops and Scotch and a 30-minute drink at BJ’s. All four showed the original clerk quip and the exact resulting charge with audio and motion disabled. |
| N69 | Three frozen portraits and their matching mouth canvases decoded byte-for-byte at desktop and portrait widths. The layers shared rendered bounds and showed the correct resting and 200 ms opacity. Dismissal, greeting expiry and reduced motion all returned the clerk to rest. |
| N70 | One live browser visitor saw the original clerk, the paid illustrated Brad portrait and the paid procedural Teal Beanie portrait. Each host removal brought back the original clerk. The same backdrop node remained mounted through both swaps, and private work audio stayed with the worker. |
| N71–N73 | Shared rules checks cover loan weighting and signed terms, nontrivial stock basis, and computer access. The Library’s Online Payments uses the rent account, and its Online Brokerage shows shares and holdings. A browser canceled one rent review, paid one $1,120.00 advance, and returned to the Library by keyboard. The rules handle retired IDs in legacy wage records. |
| N74 | A seeded two-lease account showed $520.00 in arrears at the home desk. The player paid $450.00 there, prepaid $1,300.00 from the phone while away from the desk, and saw $70.00 remaining with rent due in Week 20. Reloading after a real SQLite authority restart and replaying both payment commands preserved the balance, due week, and private receipts. |
| N75 | On published HTTPS, an occupied apartment showed a visitor the exact frozen exterior and a separate lease. The visitor saw no resident belongings, paid one $1,300 advance, and moved in on Week 8. The resident’s television stayed private. |
| N76–N77, N79–N80 | Shared commands preserved individual equipment and capacity through eviction and a new lease. The apartment art uses the highest owned computer model, while the computer action follows usable equipment. Browser and rules checks cover a last-week pawn redemption and the separate expiry race. Delivery fixtures checked per-copy theft, damage, repair and arrival, one refund after a move, and Prime and hiring closure while local food delivery continued. The release locks the repair quote at damage or breakdown and keeps an equal-tier repaired copy as a spare. |
| N78 | Shared rules covered expired Flip battery with active service, cracked Smart with an in-flight package and refunded recurring order, and an intact Smart losing renewal separately. Browser phone scores previously exercised the offline and battery states with owner-only totals. |
| N81 | One staged browser room committed a career plan, holdings, lease, purchase and hire. The host and separate TV reconnected and kept those details out of their HTTP snapshots, host WebSocket frames, DOM and played audio. |
| N82–N83 | An isolated lease test reconnects one millisecond before expiry, then tests exact expiry, explicit seat selection, credential replacement, and one held-route settlement. The actual browser recovers a host while a controller holds a route and the TV shows a town protest, then checks the new host can open named moderation and the controller can keep the original fare. |
| N85–N86, N89 | Isolated protocol verified a connected player was removed while a redirect was held, the old action failed authorization, and the TV's read-only snapshot dropped the pawn. A discarded share-order response was retried with the same ID and retained one booked lot. Restart closed the stale controller sockets and recovered fresh controller and TV scopes. |
| N87–N88 | An offline settled player moved into the next week with one private $50 prize and one $57.41 weekend debit. Rejoining or replaying settlement preserved that state. A keyboard browser check opened the alternating creator’s controls during the other turn and verified cancel and confirm against the named peer. |
| N90 | A separate live TV browser showed the quiet opening, the Week 2 protest, Week 3 freight headline and final public winner. Host and TV reloads preserved the active story, exact closure list and public role. |
| N91–N92 | Six appearances, distinct deposits and stock purchases stayed seat-scoped through two full rounds of keyboard Ready. A staged side-by-side comparison from the real browser entries produced the same opening, meal, work shift, tuition and recap for local play and simultaneous LAN with seed 42. |
| N93 | Keyboard-only Chrome purchased a meal, studied a Bovine course and verified focus return after canceled travel, purchase and study reviews. A keyboard-only dedicated host closed a one-player room while the map stayed visible. |
| N94, N96 | Independent Chrome checks recorded Ready and alternating LAN turn announcements, keyboard and touch travel dialog behavior, and seat-scoped purchase feedback. Native audio checks exercised both category toggles, travel and venue music, effects, weekly cues and private audio clearing. |
| N95 | At native 200% desktop page zoom and narrower unzoomed sizes, Firefox opened a destination review, canceled it, reopened and closed the current venue, settled End Week and displayed a private Ready gate. The 200% check confirmed the expected change in CSS viewport width in a disposable browser. [Firefox zoom API](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/setZoom) |
| N97 | Installed Firefox 161.0.1 verified the actual HTTPS map hit target, kept the rideshare review in bounds through rotation, and arrived with one $11.00 fare and two hours spent. The disposable browser used a test capability for the LAN certificate. |
| N98–N99 | Real touch input confirmed wager, deposit and delivery tip drafts at two emulated keyboard heights, including one confirmed account transfer. An isolated SQLite checkpoint restored the previous week, balance and targets, then reproduced the same settlement after reopening. Production deployment kept the original dedicated project, network and data volume. |
| N100 | The release record includes the 697 matching V1 checksums, 130 passing shared rules checks, eight passing LAN protocol checks, browser coverage and the deployed HTTPS health check. [Release evidence](MILESTONE-EVIDENCE.md) |

The record describes the checks actually run for all 100 entries. Where an entry records a narrower test, the rest of its acceptance condition remains open.

## Physical-device sign-off

Keep physical iOS Safari and Android Chrome, independent Wi-Fi certificate trust, actual sleep and rotation, and television readability at viewing distance open until the corresponding hardware is available. Browser viewport, network and lifecycle emulation can close a software milestone. Physical results require separate evidence.
