# Browser QA

Run `npm run test:reference` for the frozen V1 VGA entry. The test starts its own loopback HTTP server with exact-case paths and byte ranges for audio playback.

Run `npm run dev` in one terminal and `npm run test:local` in another for the V2 two-week playthroughs. Set `FASTLANE_WEB_URL` to test a different server. `FASTLANE_BROWSER` can point to a Chromium executable. The default on Windows uses installed Google Chrome when available. Set `FASTLANE_QA_SCREENSHOTS` to keep screenshots from the browser runs.

The touch playthrough sends touchscreen input and changes the viewport while a confirmation is open. Physical rotation, browser chrome, safe-area insets, on-screen keyboards, iOS Safari, and Android Chrome require a separate device check.

## Next 50 checks

Build with `npm run build`, then run `npm run test:next-rules` and `npm run test:next-browser`. The latter starts disposable LAN servers serving the compiled entry and an isolated database per fixture. Set both `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the staged or published compiled origin before running `node --test tests/e2e/occupancy-recap.test.mjs tests/e2e/public-travel-status.test.mjs tests/e2e/career-discovery.test.mjs`. [Milestones and evidence](../../docs/NEXT-50-BUILD-MILESTONES.md)

For the iPhone, Android, tablet, TV, and sleep/wake checks, use the [physical LAN verification instructions](physical-lan-checks.md).

For the following software wave, run `npm run test:continuation-rules`. Build and run the game server, set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to its compiled entry, then run `npm run test:continuation-browser`. The HTTPS static checks use the project CA or the path supplied by `FASTLANE_QA_CA`. Set `FASTLANE_QA_LINUX_ASSETS=1` against the Linux container to include the case-sensitive asset path check. [Software milestones and evidence](../../docs/NEXT-20-SOFTWARE-MILESTONES.md)

For the next 50 software checks, run `npm run test:wave-e-rules` and `npm run test:wave-e-browser`. Set both browser URL variables to a compiled game with its own test database. Use a quiet origin when running several full suites because all browser contexts on one machine share the room-creation allowance. [Milestone results](../../docs/NEXT-50-SOFTWARE-MILESTONES.md)

## Frozen V1 reference

The active VGA file passed in headless Chrome 158. The test started a two-seat game, opened Dollarish, switched to the Main Street district, and opened Corner Stop. Both stores loaded their separate background and character images and reached the MP3 playing event. No runtime exceptions or HTTP failures were observed. Phone, City Map, the week badge, and the time meter were inside the VGA map. V1 End Week was in the sidebar.

## V2 local slice

Three real-entry tests passed in headless Chrome 158, including against the immutable published build. Two seats completed two weeks using mouse and touchscreen input. Both paths exercised canceled travel, the seeded Main Street closure, paid fares, meal checkout, shifts, four handoffs, and the previous-week recap. The fare was $11.00 in Week 1 and $17.00 after the closure in Week 2. Payment and shift totals carried into the next week once. The seeded weekend charged $57.41 and $47.98 to the two respective seats before Week 2. Repeated input on detached controls did not reach the next seat. The Ready gate removed private prices, meals, recap, active audio, private focused controls, and previous announcements from the document.

Touch tests rotated from 390 × 844 to 844 × 390 with a paid trip under review and from landscape to portrait with a purchase under review. The quote and item stayed selected and confirmation committed once. The venue docked at the bottom in portrait and at the side in short landscape. On desktop, Dollarish and Corner Stop loaded their themed layers. The shop and receipt survived opening and closing Game Settings through the phone. Exposed map links started the ordinary travel review. Exhausting time at Poutine Palace left the venue open for a zero-time purchase and closing the venue settled the week.

The stage uses a demo job and rideshare access, a small catalog, and a seeded road closure. Full stock rotation, alternate portraits, venue-specific services, V1 weekly events, and physical-device behavior belong to later verification.

## V2 simultaneous slice

Set `FASTLANE_LAN_URL` to the Docker LAN origin and run `npm run test:lan`. The HTTPS run used a dedicated headless host context and three independently authenticated controller contexts in Chrome 158. It completed two simultaneous weeks. The map remained mounted while a pawn moved, the Week 2 protest appeared, the host refreshed, and the host moderated seats. The controllers started Week 3 with $2,027.53, $1,995.11, and $2,020.53 after their own seeded weekend spending. Host HTTP and WebSocket projections carried public movement and events without player finances, hours, receipts, or credentials. Player and host credentials received the expected role errors on each other's commands.

An unused controller had no eligible seats while all players were connected. After two same-name seats dropped, the test selected Seat 2, canceled its recovery request, and submitted it again for host approval. The new controller restored Seat 2's balance. Seat 1 remained dropped and held Week 3 open until the host removed it. The host also removed a connected player, whose controller cleared its private view. Removing the last seat closed the room with the city map still displayed.

The six-controller browser room rejected a seventh join. Two real Dollarish application requests carried the same vacancy version. One applicant was hired, the other received a decline, and each valid application used two hours and left cash unchanged. Replaying both command IDs returned their original receipts without using more time. In another browser room, the first $19.00 purchase reached the server and its reply was deliberately discarded. The browser retried with the same command payload, and the seat had one meal, one $19.00 purchase, and $1,970.00 after its fare.

The browser contexts accepted the test certificate for the Docker origin. Separate physical devices, trusted CA installation on those devices, Wi-Fi client isolation, and a TV-connected host remain separate checks.

## V1 portraits and music in V2

Run `npm run test:presentation` while the local web entry is running. Set `FASTLANE_LAN_URL` to include the deployed LAN case. All 37 imported music tracks and six illustrated portraits matched their frozen V1 SHA-256 checksums. The six other setup appearances are drawn using the V1 pixel artwork instructions.

The local browser test decoded the setup intro, default Jones travel, alternate travel, Poutine Palace, and Corner Stop tracks. It paused and restarted the intro, disabled music without muting the purchase sound, and confirmed that the outgoing private track stopped before Ready. The two selected illustrated portraits followed their own players through handoff, and the Teal Beanie preview rendered during setup. Headless Chromium verified playback events and an advancing playhead. Audible output on physical devices remains unverified.

The deployed LAN browser test showed selected portraits on the host roster and pawns and on the appropriate controller. Rejoining a dropped seat restored its portrait, and a kick stopped the controller's private audio. Host playback contained no private controller media, and a visitor did not hear an unrelated player's work cue. A deployed venue MP3 returned a valid `206` response to a 32-byte range request. The worker swap preserved the same venue backdrop node and removed the default clerk and mouth. Four unchanged V1 illustrated portraits are opaque and visually cover that backdrop when substituted.

## Two-player turn-based LAN

Set `FASTLANE_LAN_URL` to the deployed origin and run `npm run test:turn-based`. Two authenticated Chromium contexts completed two weeks through the Docker HTTPS entry. The creator occupied Seat 1 and started the match after Seat 2 joined. A third context saw the full-lobby message. Each player traveled to Poutine Palace, bought a meal, worked a shift, and ended their turns. The creator started Week 3 with $2,027.53 after seeded weekend spending. End Week activated the next seat automatically. Replaying the same settlement returned its original receipt and left the next turn intact.

The waiting browser showed the public map, withheld the action controls and private snapshot, and stopped the outgoing music. A fresh End Week request from either waiting seat was denied. The creator could open room controls while awaiting their turn, and a connected Seat 2 lost access when kicked. Reloading both browsers preserved their assigned portraits and balances. Opening `/network?menu=1` showed the room chooser and **Resume room** restored the saved session. A second test opened turn-based setup from a saved simultaneous host session, then resumed that same host and code. The checks used isolated browser contexts on one computer. Separate physical devices remain unverified.

## Food and home inventory

Run `npm run test:food` with the local web entry running and set `FASTLANE_WEB_URL` if using a different port. Set `FASTLANE_LAN_URL` to include the deployed check. The fixture checks frozen V1 prices, pack sizes, the pantry flags, appliance capacities, and six copied item-art checksums. V1 identifies pantry stores by `canned` or `bulkPantry`, so Corner Stop's uncanned crackers still occupy cold storage. The V1 turn-start code trims excess cold stock from the newest pack first.

The shared-device test stored a $19.00 Poutine Palace meal and counted it only after eating at home. It filled the four-can pantry, declined a fifth can, and checked that Dinner In a Box and Fridge Door Fusilli each add two cold meals. The $14.00 Fusilli receipt showed 4/2 and the full spoilage warning at 1366 × 768. The newer Fusilli spoiled at the owner's next Ready. Discarding and eating at home updated only the relevant stock and meal count. The other seat kept Auto Eat on, installed the $95.00 fridge, and automatically ate their oldest stored takeout before the next week's trim. Their two grocery packs remained at 4/4 capacity.

On the deployed HTTPS entry, a deliberately lost $16.00 grocery reply retried with the same command ID and produced one charge and one two-meal pack. Attempts to buy a fifth can or Eat and Discard away from home left cash, time, purchase totals, and inventory unchanged. A private Week 2 notice reported that one meal from the newer Dinner In a Box spoiled. The owner had $1,891.59 after seeded weekend spending and started with 54 hours after missing their meal. The other seat saw neither the notice nor the previous player's stock.

## Housing, rent, and arrears

Run `npm run test:housing` while the local entry is running. Set `FASTLANE_WEB_URL` if it uses a different port. Set `FASTLANE_LAN_URL` to include the deployed test. The fixture verifies the frozen V1 rent amounts, payment interval, grace period, eviction surcharge, and park theft chance.

The local browser case canceled and confirmed a $1,120.00 Slum prepayment and a $1,300.00 Gated lease. Repeating the old confirmation did not debit the prepayment again, and the pending move blocked a second lease. The Slum prepayment advanced the next bill from Week 4 to Week 8. The other seat stayed at Slum through Week 3, saw the move notice only after its Week 4 Ready, and became a Gated resident with $552.08 after weekend spending and the first rent due in Week 8. End Week billed neither seat twice.

The deployed browser case used one dedicated host and two controllers. It paid $1,120.00 in Week 4. After seeded weekend spending, Seat 1 applied its remaining $538.23 to Week 8 rent, leaving $581.77 past due and a Week 14 deadline. A $50.00 family gift helped the seat buy $15.00 work clothes and earn a shift. One controller canceled and then confirmed a $50.50 phone payment. Repeating that command returned its original receipt and left $67.18 cash and $531.27 past due. At home, the $1,651.27 advance quote included that current debt. The host's HTTP and WebSocket views and the other controller omitted the payer's finances.

The pending phone confirmation kept its $50.50 amount, stayed within the map, and retained keyboard focus when resized from portrait to short landscape. Later, another rent bill left the Week 14 deadline in place. At the start of Week 15, the browser showed the private eviction notice and the actual West End Park camp with $1,601.95 arrears, no power, and two cold spaces. The Gated lease quote included a $260.00 surcharge for $1,560.00 due upfront. Seeded park theft was exercised in the rules tests. The browser eviction case carried no possessions to steal.

## Bovine University and Employment Office

Run `npm run test:education` while the local browser entry is running. Set `FASTLANE_LAN_URL` to include the deployed check. The frozen reference fixture verifies 44 courses, the Programming Fundamentals prerequisite chain, tuition and time rules, the eight-course degree, the no-fee two-hour office application, and Box Folder's $10.25 hourly wage.

The local browser showed all 44 subjects and drew prerequisite links for the selected course. It grouped Programming Fundamentals, Data Structures, and Software Architecture by depth and opened their prerequisites by name. Three Programming levels used eight hours each and charged $60.00 only once. Completing the third level unlocked Data Structures, whose first level cost ten hours and $60.00. The first seat applied for Box Folder at Employment Office and worked an $82.00 shift. The second seat saw its own empty record and an unqualified Plant Manager application consumed two hours with separate education and experience reasons.

The deployed browser case kept a paid study level across controller reload. Two controllers opened the same Box Folder vacancy and submitted both confirmations. A single hire resulted, and both valid applications used two hours with no cash charge. Replaying either command returned its original receipt without using more time. A fresh command with an obsolete personal quote was rejected and used no time. The hired controller worked an $82.00 shift, received 6.4/6.4 credited hours toward Tape Gun Operator at the fast career setting, and secured that promotion with Career 20. Host HTTP and WebSocket projections omitted individual study and job records.

## Banking and stock exchange

Run `npm run test:banking` with the local web entry available. Set `FASTLANE_LAN_URL` to include the deployed case. The fixture checks the seven frozen V1 initial share quotes, savings rate, loan amounts, and rates. The local browser canceled one transfer, deposited $125.50, withdrew $25.50, and traded whole LEAK shares. Invalid decimal and oversell inputs left balances unchanged. The starting Crew Member borrowed and repaid $250.00 at 5%. Another seat saw its own empty account. Week 2 paid $0.25 private savings interest to the account owner and showed the same stock quotes at Trusty Dollars Bank and Magic Bullet Online Brokerage.

The deployed browser dropped a $100.00 deposit reply after the server accepted it. The client retried the same command and the balance moved once. An offsite transaction was denied. The owner borrowed $250.00, paid $75.00 when the first bill opened in Week 5, and paid off the remaining $187.50. The final controller state had $556.84 cash after seeded weekend spending and $101.00 savings. The host and the second controller did not receive the owner's account or receipts.

## Pawn Again and appliance repair

Run `node --test tests/e2e/pawn-repair.test.mjs` with the local web entry running. Set `FASTLANE_LAN_URL` to include the deployed case. The fixture checks frozen V1's four-week loan, 40% redemption interest, final-day eligibility, and the fridge record.

The local shared-device case bought the $95.00 mini-fridge, filled all four cold spaces, and saw the 4/2 capacity warning before pawning it. Canceling made no change. Pawning credited $23.75, and redemption cost $33.25 and restored storage capacity. The seeded Week 3 breakdown and spoilage appeared only on the owner's turn. A $14.25 manual repair restored refrigeration after the player canceled an earlier review. The permanent $33.25 sale created no redemption ticket. The next seat saw its own untouched state.

The deployed case used a dedicated host and two controllers. The collateral ticket remained private and redeemable through Week 5. In Week 6 it expired into one $61.75 listing that both controllers could see. Two synchronized confirmations produced one sale. The other controller kept its cash, neither spent time on the purchase, and replaying the successful command produced no second charge. The public host's HTTP and WebSocket views contained no tickets or player balances.

## Phone services, Puber Eats, and Sherwood Prime

Run `node --test tests/e2e/delivery.test.mjs` with the local web entry running. Set `FASTLANE_LAN_URL` to include the deployed case. The frozen V1 fixture checks the Fewster Smart, poutine and mini-fridge catalog prices, tip guarantee, delivery time, surcharge, phone markup, and shipping minimum.

The shared-device browser checked that the basic phone starts offline, canceled a phone purchase, and bought the $320.00 Fewster Smart. A $19.00 Garden Salad Poutine showed a $32.30 subtotal and a $9.69 tip at 30%. The $41.99 order consumed one hour and logged a meal. Canceling a prepaid weekly order refunded $41.99. The player restarted the order and paid $129.00 for a mini-fridge via Sherwood Prime. Both arrived in Week 2 with no new charge and the fridge provided four cold spaces. The second seat's phone did not expose the delivery apps or the first player's notices.

On deployed HTTPS, a command sent without a Smart phone was denied and used no cash or time. The browser deliberately lost the first weekly-prepay response and automatically retried the same payload. Both receipts matched and the $41.99 debit occurred once. Reload preserved the weekly meal and fridge orders. Both arrived in Week 2 with no second charge. The seeded weekend debited $57.41. The private account had 53 hours after a six-hour prior-week hunger penalty and one-hour delivery. The dedicated host and the other controller did not receive the owner's deliveries or receipt details.

## Public TV display and travel redirects

Set `FASTLANE_LAN_URL` and run `node --test tests/e2e/redirect-display.test.mjs`. The browser opened the new TV tab from the dedicated host controls. A separate browser with only the display cookie loaded the public map and received `401` for both room session and host moderation requests. The display had no action buttons. Its moving pawn snapshot included a public pause time and omitted the controller's fare and quote.

The driver tapped a destination during a confirmed rideshare. Resizing from short landscape to portrait kept the redirect quote and keyboard focus inside the board. Cancel resumed the original route and kept cash and hours intact. A second redirect arrived at Corner Stop and used the quoted fare and hours once, including after replaying its confirmation. Both the TV and touch checks used headless Chrome contexts. Physical phone rotation and a TV connection remain unverified.

## Casino, cinema, and hospital

Set `FASTLANE_LAN_URL` and run `node --test tests/e2e/special-venues.test.mjs`. The browser rejected a sub-cent stake and canceled a $200.00 dice review without spending cash or time. After confirming the wager, two valid dice determined the payout. Replaying the command left one play in the ledger. A complimentary buffet consumed one hour and counted as the week's meal.

Cinemeh offered five films. The selected film charged its quoted price and time and awarded its quoted Happiness. Please Wait General charged $40.00 for a doctor visit and restored Health to full, and the $20.00 dietician charged two hours. The posted film image and both consultant portraits matched the frozen V1 files byte for byte. The doctor stayed over the hospital backdrop without the default employee mouth. The host and second player did not receive the first player's service results.

## Retail and transport

Run `node --test tests/e2e/retail-transport.test.mjs` with the local browser entry available. Set `FASTLANE_LAN_URL` to include its deployed case. The frozen V1 fixture checks the original bike, scooter, game, refurbished computer, and library book records.

The local browser disabled the Bike and E-scooter modes before ownership. It canceled, then confirmed one $180.00 bicycle purchase at Wallymart and blocked a duplicate. Bike became the current mode and quoted less time than walking from Wallymart to Slum Lord Apartments at no fare. At the library, the $20.00 Web Development book used two hours and appeared as a study discount in My Belongings. The Wallymart computer game ran once at home after buying a refurbished computer. The next seat still had its original cash and no access to the first player's bike, game, or study record.

On deployed HTTPS, the browser lost the first $300.00 scooter purchase response and received the original receipt on its automatic retry. The controller owned one scooter and paid once. A $1,500.00 chauffeur hire paid once and the first ride had no fare. When the player could not afford another week, a private notice explained the fallback. Confirming the fallback used the seeded $17.00 rideshare fare and three hours. The other controller and display omitted the owner’s private scooter, hire and fare details.

## Online hiring and Bare Necessities

Run `node --test tests/e2e/hiring-club.test.mjs`. Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the test server to use the published browser entry for both cases. The frozen V1 fixture checks cover, dancer job data, office and online timing, library fee, and the one-to-three-week response window.

The shared-device browser canceled and then paid $5.00 for a 30-minute library application. It carried the seeded application to its Week 4 decision. The other seat saw an empty application list. The applicant also paid the $5.00 Club cover and then $10.00 for eight hours of relaxation. The displayed stage decoded and matched the frozen V1 art byte for byte. After accepting the Dancer offer, the seat worked an eight-hour shift and received base wages and private tips.

The deployed LAN test used a standard phone with no Jobs app and an upgraded Smart phone. The application was free, took 30 minutes, and stayed pending across weeks. Replaying the original command used no more time. The owner also paid $1,120.00 in advance using the phone while at Best Buyish and moved their due date to Week 8. Reload preserved the offer. The confirmed Club shift credited $112.00 base pay plus its rolled tips, and the dedicated host and neighboring controller did not receive the applicant's private records.

## CBC Press Desk, setup, and victory

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:news`. The local browser started at Gated Community with $1,800.00 and per-seat victory targets. CBC disabled an ineligible correction, allowed a hardship review to be canceled, and paid $6.00 once after confirmation. Completing Programming Fundamentals met the configured Education target. End Week showed the winning player on the board and removed the active play controls.

On deployed HTTPS, the host selected opening cash and each controller joined with a distinct Career target. The $6.00 hardship award replayed without another charge or time debit. A $15.00 employer tip lost its publication slot to the seeded Week 2 Main Street protest, with the explanation on only the reporter's controller. A 40-hour investigation then appeared as a Week 3 public headline on the host map. The requester, private timing, balances, and submission details stayed off the public HTTP and WebSocket projections.

## Workplace and apartment computer check

Use `npm run test:work-computer` with `FASTLANE_WEB_URL` set for the local browser entry and `FASTLANE_LAN_URL` set for the simultaneous room entry. The suite uses the actual desk, four service links, and a confirmed deposit. It checks Work for Week, the saved full and partial shifts, replay, a zero-time meal, and private handoff. The touch case rotates from 390 × 844 to 844 × 390 with Job Applications open and returns through the computer menu to the same apartment.

## Better job alerts and relaxation

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:alerts-relax`. All three cases passed in Chrome against the frozen source and published build. In local play the Flip listed three jobs, removed Picker after a library application, and retained the owner's choice after handoff and a new week. Riverside and the powered apartment awarded Happiness in proportion to time. The apartment stayed open at zero hours until the player closed it.

In simultaneous play a Smart phone kept its preference and pending application after reload. The host and neighboring controller received no private alerts or mugging losses. Two seeded muggings cost $40 total at West End Park. Replaying relaxation and venue close left the same balance and settlement. The browser case covers the seeded Week 1 job list. Later career lists, an expired plan, a dead battery and physical phone use remain unverified in the browser.

## Map building targets and road signs

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game, then run `npm run test:map-destinations`. The desktop and emulated touch cases press the centers of the Gated Community and Bovine University buildings on the City and Campus & Civic maps and check the actual travel review. Touch covers 320 and 390 pixel portrait and rotation to 844 × 390 with a paid quote pending. It also checks Ready privacy and uses the West End and Main Street signs while retaining an open Dollarish shop and its selected item.

All three cases passed on the published build. In simultaneous play, the controller arrived at Gated Community, the other player stayed at Slum Lord Apartments, and the host map showed the new public position without exposing fares, cash or time. Physical touch and full travel through the remaining map destinations still need verification.

## Private weekend story

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:weekend`. The suite compares the new card against V1 and checks a $57.41 movie story and a $0.00 free weekend. It verifies the exact scene and original music bytes, Chrome audio playback, rotation, independent notice dismissal, private Ready handoff, and the signed recap amount. LAN reload and replay leave one committed charge, and the dedicated host receives neither controller's story or track. Physical audio playback remains unverified.

## Private rent and hours notices

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:turn-start-notices`. The local case buys the frozen $32.00 item, then sees 24 hours available after its 30-hour penalty and the six-hour missed-meal penalty. It checks both notice illustrations and audio cues, scroll and dismissal in emulated short landscape, and the private Ready handoff. The Week 4 LAN case reloads the current lease reminder, settles the bill once, and confirms the prepaid seat has no current bill. The host never receives either player's private notices.

## Employment and chauffeur notices

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:employment-notices`. Local Chrome files an application at the library, verifies its offer and expiry, and checks attendance after a separate office hire. The LAN owner loses chauffeur service after the opening week, reloads with the same balance, and sees the fallback fare only on their controller. It also checks workplace art, independent dismissal, and private employment and transport information.

## Lottery draw and prize recap

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:lottery`. Two seats buy the original $100.00 pack at Corner Stop. With seed 42, one player sees a $50.00 payout with their selected portrait and the V1 cue. The other receives only the $0.00 result. The test checks reduced motion, sealed purchase, independent dismissal, and one $50.00 prize in the recap for the payout week.

All three cases passed. LAN purchase replay left one paid, sealed pack, and reload after Week 2 preserved the exact prize and balance. The host received no private payout data or lottery sound. The shared rules also checked the two outcomes across local handoff and recap.

## Previous Week Recap

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game and run `npm run test:week-recap`. The local case records $49.00 in purchases, $42.00 in fares, $90.00 in wages, eight hours worked, one of two required meals, and the settlement value of Health. It changes cold storage from 2/2 to 1/4 in the new week and opens the prior recap again to confirm the older values. A subsequent recap shows $0.25 in savings interest. The LAN case compares the owner's recap before and after reload, checks the waiting controller, and inspects the dedicated host's public feed.

## Work injuries and delivery records in the recap

Run `npm run test:recap-incidents` with `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` set to the published game. The seeded local case applies for Box Folder and works 44 hours. The recap shows the paper cut and two Health points lost separately from the food effect. The refund case moves home while a package is on order, then cancels a prepaid meal. It compares the two refund rows. The LAN case places an order that no courier accepts and verifies which week records it, including after reload and in the host’s public feed.

## Classic setup and venue parity

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the published game. Run `npm run test:parity` for the Classic opening and private Start Week acknowledgment, device settings, newspaper purchase, garbage outcomes, hospital consultations, and market-priced leases. Run `npm run test:catalog-matrix` to open all 34 venues from the VGA map and check layout and image loading on desktop, 390 and 320 pixel portrait, and 844 and 640 pixel short landscape.

Run `npm run test:resume-travel` to pause the controller's JavaScript during a paid LAN trip and verify host arrival, the controller's resumed state, and the paid fare after replay and reload. This uses Chrome's debugger and checks that the controller timer stops.

## Career plan and rotating venues

Run `npm run test:career-plan` for employment target selection, replacement, travel review, live tuition and experience at Bovine University, and private persistence and clearing. Run `npm run test:rotating-venues` for the shared cinema program, ticket purchase, poster and garbage preview behavior, and weekly stock changes at Threads. Set the game URLs as above. `npm run test:redirect` also checks restoring the clean TV display and refreshing the controller with a redirect still pending.

## Twenty additional milestones

Set `FASTLANE_WEB_URL` and `FASTLANE_LAN_URL` to the running game. Use `npm run test:career-discovery` for remote plans, employer search, and office records. `npm run test:retail-matrix` covers staffed retail checkout, Cinemeh concessions, room and appliance art, and neutral belongings at the park. `npm run test:casino-stage` and `npm run test:final-hour` cover committed wager results and a final study or consultation. `npm run test:host-recovery` uses the downloaded file in a separate browser, and `npm run test:device-matrix` covers Chrome, Edge where installed, and emulated tablet touch and connectivity. `npm run test:lan` includes the 720p and 1080p clean TV checks. The coworker layer is included in `npm run test:presentation`.

## Additional gameplay and release checks

- Use `npm run test:quick-navigation`, `npm run test:stock-holdings`, `npm run test:retail-quantity`, and `npm run test:delivery-discovery` for travel shortcuts, private phone scores and quotes, eligible quantities, and the delivery menus.
- Use `npm run test:news`, `npm run test:weekend`, `npm run test:week-recap`, `npm run test:recap-incidents`, and `npm run test:career-plan` for the private notices and weekly transaction history.
- Use `npm run test:venue-finishes`, `npm run test:threads-rotation`, and `npm run test:rotating-venues` for exact storefront artwork, private purchases, and consecutive weeks of costume or cinema stock.
- Use `npm run test:mode-parity` and `npm run test:shared-device-seats` for direct comparison of local and LAN outcomes and for six-seat Ready handoff.
- Use `npm run test:accessibility`, `npm run test:keyboard-play`, `npm run test:keyboard-drafts`, and `npm run test:audio-boundaries` for browser accessibility trees, keyboard and touch, input drafts during viewport shrink, and original music and effects through handoffs.
- Use `npm run test:public-privacy`, `npm run test:public-travel`, and `npm run test:host-recovery` for separate host and TV views, route progress, and moderator recovery while a private quote is held.
- Use `npm run test:firefox` against the real game entry to verify map hit targets and trip review bounds in portrait, landscape and native 200% zoom. The test uses installed Firefox and a disposable profile. Set `FASTLANE_FIREFOX` if the Firefox executable uses a different location.
- Use `npm run test:social-drinks`, `npm run test:employee-speaking`, and `npm run test:tv-continuity` for timed drinks and clerk quips, frozen resting and talking art, and a separate TV through the final standings.
- Build first, set `FASTLANE_WEB_URL` to the running game, and use `npm run test:remaining-parity` for the compound Ready notice, market hiring freeze and reopening, and a rent catch-up that survives a restart. The rent case starts its own loopback authority with a temporary SQLite database and serves the current build.

