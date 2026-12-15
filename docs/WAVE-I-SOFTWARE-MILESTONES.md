# FastLaneFamily V2 map controls and venue parity

This follow-up continues the [full UI audit](UI-DESIGN-PARITY.md) and the [previous verified release](WAVE-H-SOFTWARE-MILESTONES.md). The placement baseline is the frozen VGA atlas. Its upper-right controls are Work, Fast Food, Home, University, Phone and City Map in that order. End Week uses the lower edge of the V2 board.

The team review scored the bounded change **93/100**. Verification emphasized map hit areas, venue and Phone stacking, unchanged private seat boundaries, and exact debits when controls act directly.

**13 software milestones passed.**

| ID | Newly verified outcome |
| --- | --- |
| I001 | The six shortcut icons are physically in the upper-right corner of the map frame in frozen VGA order. Current Location and the separate destination picker retain their existing actions. |
| I002 | Office and Dollarish preserve two distinct hit targets for on-map Phone and Close venue. The Office path was directly exercised at 1366×768, 1440×900, 390×844 and 844×390. |
| I003 | Short-landscape mode retains reachable Work and Fast Food icons. At 844×390 and 640×320 an actual map tap still reaches Bovine University. |
| I004 | End Week stays in the lower board dock. A week-two bank notice and multiweek Pawn notices leave the action available. |
| I005 | Cinemeh opens with the five shared weekly films and three concessions together. Genre filters derived from the actual lineup show only matching films. |
| I006 | The Bank ticker shows the seven market quotes and changes, updates after a real share order, and supports Pause and Resume through a rerender. |
| I007 | Reduced motion gives the Bank ticker a static scrollable view. The Library Brokerage Quotes tab exposes the ticker without requiring a visit to the physical branch. |
| I008 | Direct Pawn Buy removes one shared listing. Two buyers with the same listing version race through the real row controls, and only the winner pays and receives the item. |
| I009 | Redeem commits from the priced row. The exact-cent amount is accepted, a one-cent shortfall disables redemption, and the other ticket remains. |
| I010 | The two hospital cards book Doctor and Dietician directly at the displayed terms, retain their private speaker and receipt, and restore focus to the pertinent treatment on dismissal. |
| I011 | Phone retains the open venue and its inspected product, traps keyboard focus in the active panel, and returns focus to the on-map Phone when closed. |
| I012 | Show Comprehensive Info defaults off and reveals Prime and Puber detail when enabled without spending cash or time or changing the other browser's setting. |
| I013 | JobSlurp's optional opening details are controlled independently from the basic job listing and genuine eligibility or refusal information. The exact next-opening and free Library application path passed. |

## Release verification

- TypeScript, the build and all 237 game-rule and protocol fixtures passed. The workspace and immutable staging bundles matched across all 427 files.
- Independent QA passed 15 focused checks on the final bundle. The seven selected final playthroughs passed, including one-screen desktop and touch, two-browser alternating, dedicated host and three simultaneous controllers, six-controller Office applicant contention, and read-only TV privacy. The full 12-case mode suite passed on the preceding desktop placement revision.
- All 34 physical game venues opened in desktop and phone layouts. The narrow Cinemeh and Best Buyish follow-up checked the actual scrolling rail and confirmed their actions can be brought into view. The 16-case Pawn, exact-economy and saved-boundary suite passed. The physical Bank ticker, real loan ledger, mixed weekly Cinemeh catalog, paid treatment and private Office cases passed their focused browser checks.
- Both valid applicants spent the quoted 120 minutes and one was hired. Host and TV did not expose private controller cash, hours or actions.
- The existing `fastlanefamily` Compose app was replaced after finding zero active players. Its network, data volume and unrelated Docker inventory were preserved. The published image is `sha256:602470533e5ed21d36190974657f76f9fc90995266af7a77816bf5d8c34e6a5a`.
- The [published entry](https://192.168.4.219:17442/) returned CA-trusted HTTPS health. All 426 compiled assets and 32 server, rules and package files matched by SHA-256. Published entry routes, Linux path handling and MP3 seeking passed. Two real browser checks on the published one-screen entry independently passed map placement and Phone over Dollarish.

## Remaining parity

The [UI audit](UI-DESIGN-PARITY.md) and the [location matrix](LOCATION-INTERFACE-PARITY.md) retain the other source differences. They include CBC, club, residence and park presentation, workplace visitor and owned-role cards, warehouse closure presentation, uncovered Comprehensive Info details such as caffeine and Relax, and the wider portrait and assistive-technology inspection. Native-device gates C013–C017 remain open.
