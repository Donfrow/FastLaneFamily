# Venue window parity follow-up

The original VGA window is the comparison surface. The browser audit reproduced different V2 sizes for the Employment Office, Casino, apartments, retail venues, and other services. Frozen Dollarish and the 20 flagged venues had identical dimensions at each sampled viewport. The team approved one shared frame and individual venue content, with a decision score of 93/100. The main tradeoff is matching the desktop reference footprint while retaining usable vertical space below the V2 HUD on phones.

| Viewport | Frozen window | V2 shared window |
| --- | --- | --- |
| 1440 × 900 | 682.2 × 553.5 | 682 × 554 |
| 390 × 844 | 286.1 × 232.2 | 374 × 521.4 |
| 844 × 390 | Map-centered frozen window | 510 × 233 map-side dock |

The phone window uses the V2 board’s available height to limit scrolling. It still uses the same frame and close target across buildings. [Comparison test](../tests/e2e/venue-layout-parity.test.mjs)

| Venues | Corrected presentation |
| --- | --- |
| Bulkco, Threads, and Cinemeh | Source-based rail and catalog finishes, visible row prices, pinned right-rail art, and compact categories. Cinemeh uses separate film names and direct priced ticket buttons. Opening the venue shows an idle poster. Selecting a film opens details. |
| Magic Bullet Book Repository and Trusty Dollars Bank | Library tools appear before the catalog categories in frozen order. The Bank shows Savings, Loans, and Stock Exchange in order. Savings shows both balances above the amount controls. |
| Bovine University and Please Wait General | The University uses the frozen-style course rows and prerequisite presentation. The clinic puts two priced treatment actions beside separate disclosure controls and keeps consultation speech in the portrait rail. |
| Techno Bros, Leaky Valve Chemical, Box Factory, Cracker Factory, Hernia’s Lumber, and Fulfillment Centre #4 | Venue-specific finishes surround the standard clerk and center service areas. Jobs are applied for at the Employment Office. The Warehouse keeps its closure state. |
| West End Park, Riverside Park, Gated Community Apartments, and Slum Lord Apartments | Scenery fills the body. Location actions and lease or rent controls share a compact lower-left panel. Resident and visitor scenes retain their different controls. |
| Pawn Again, Bare Necessities Strip Club, and Lucky Strike Casino | Pawn uses paper rows with separate price buttons. The Club stage fills the desktop center with visit actions at left. The Casino keeps its dedicated wager stage, status, controls, and cashier within the shared frame. |

Short-landscape district links sit below the map art and shortcuts sit above it. This leaves the building targets available to touch and pointer input. Other independently recorded findings from the [VGA audit](EXHAUSTIVE-VGA-AUDIT.md), including workplace portrait substitutions, the Club’s equipped-player portrait, and the two missing audio cues, remain open. Native screen-reader verification and physical gates C013–C017 remain open. [Physical runbook](../tests/e2e/physical-lan-checks.md)

## Verification and release

- The browser opened 21 frozen windows at both reference viewports and measured all 34 V2 venues in three layouts. Every close control passed hit testing. The paired captures show the 20 reported venues and Dollarish. [Exact candidate results](../.flf-data/venue-layout-published-browser.log) · [Side-by-side screenshots](../.flf-data/venue-layout-published-captures/venue-layout-comparison.html)
- The browser also verified the 135 previews, both rotating catalogs, Cinema’s exact $12 direct purchase, Hospital consultations, resident and visitor apartments, and a Wallymart purchase after a peer update at 375 × 280. Phone and landscape runs used browser emulation. [Venue and catalog checks](../.flf-data/venue-layout-release-browser.log) · [Service checks](../.flf-data/venue-layout-release-services.log) · [Compact receipts](../.flf-data/venue-layout-compact-regression.log)
- One-screen, alternating, and simultaneous play ran on disposable databases. In the simultaneous game a dedicated host and three controllers played two weeks. The host and TV remained public, and both valid applicants spent the same two hours when competing for one job. [Mode checks](../.flf-data/venue-layout-mode-browser.log) · [Exact candidate alternating turns](../.flf-data/venue-layout-published-browser.log)
- The existing Compose service started healthy on image `sha256:63e214dd73a636ae31edfcfe6aafed0dfc15bcf83d302684edac0012c7945ae9`. Deployment confirmed zero active players and retained the network, data volume, and unrelated Docker resources. [Published game](https://192.168.4.219:17442/) · [Release record](../.flf-data/venue-layout-release-resources.json)
- All 426 published assets matched the compiled files by SHA-256. Chrome opened the one-screen, alternating, simultaneous hosting, controller and clean TV entry pages without issuing a state-changing API request. [Published assets](../.flf-data/venue-layout-published-static.log) · [Live browser entry results](../.flf-data/venue-layout-published-entry.json)
