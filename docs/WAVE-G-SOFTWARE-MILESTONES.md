# FastLaneFamily V2 Employment Office and venue exit milestones

This ledger follows the completed [F001–F050 release](WAVE-F-SOFTWARE-MILESTONES.md). It records distinct acceptance outcomes from this follow-up. Gameplay verification uses a disposable stage and the [frozen VGA reference](../reference/v1/fewsters-in-the-fast-lane-vga.html).

**15 software milestones passed.**

| ID | Verified outcome |
| --- | --- |
| G001 | Clicking a different building after spending the final hour at a local venue settles once and adds no trip or fare to the recap. |
| G002 | Clicking a LAN map shortcut with zero hours at a venue submits one close action, preserves location and cash, and keeps the result off host and TV. |
| G003 | A saved week that opens at zero hours lets the player close and reopen home until they choose End Week. |
| G004 | Clicking the current venue or a workplace closed by protest leaves the final result open. A subsequent valid departure settles the week. |
| G005 | Jobs lists positions by hourly pay, title and employer. |
| G006 | Wildcard search and the employer selector clear one another. Changing job level clears a selection that is no longer visible. |
| G007 | Job hints start off. Enabling hints shows Qualified and Possible on the corresponding listings. |
| G008 | My Education shows Current Job, and returning to Jobs restores the selected filters. |
| G009 | A confirmed application uses two hours and no cash, with distinct private hire and refusal text. The next row or filter clears the previous result in one action. |
| G010 | Two simultaneous applications for the same version of a vacancy both use 120 minutes. Exactly one hires, and the results stay private. |
| G011 | One-screen and two-browser alternating games each complete two weeks through their normal launchers. |
| G012 | A dedicated host, public TV and three controllers complete two simultaneous weeks. Host and TV omit private career, financial and action data. |
| G013 | The existing Compose app is replaced after a zero-player check, preserving its network, data volume and unrelated Docker inventory. |
| G014 | The published endpoint passes CA-trusted health, all 426 asset hashes, Linux asset handling and audio seeking. The 32 container server, rules and package files match the workspace. |
| G015 | Published Chromium opens all five entry paths and plays the updated Office on one screen, with zero API writes. |

The six independent acceptance checks ran through the real Chromium browser entry. The related browser and static checks passed 14 of 14, the adjacent Office and career browser checks passed eight of eight, the three-mode suite passed 11 of 11, and the rules and protocol suite passed 235 of 235. [Venue exit tests](../tests/e2e/v1-venue-exit.test.mjs) · [Employment Office tests](../tests/e2e/v1-office-behavior.test.mjs) · [Rules](../.flf-data/v1-office-rules.log) · [Browser regressions](../.flf-data/v1-office-regressions.log) · [Modes](../.flf-data/v1-office-modes.log)

The [published game](https://192.168.4.219:17442/) runs `sha256:e39235d93da8ef5ef3086bbdc650e2c0b33b8e25869038a10633f7eb062d683a` on Node 22.23.5. Served HTML SHA-256 is `6b1e0737dc374ab434a5cca5cb3e712f93419369d2d85a3ba49c8614f140e317`. The deployment preserved the existing network and data volume, 16 other containers, eight networks and 235 volumes. [Docker evidence](../.flf-data/v1-office-release-resources.json) · [Published assets](../.flf-data/v1-office-published-static.log) · [Published browser](../.flf-data/v1-office-published-entry.json) · [Server hashes](../.flf-data/v1-office-server-verification.json)

V2 still asks for application confirmation and shows selected-job requirements independently of job hints. The separate V1 Phone preference for job requirements remains open, as do the five [physical LAN gates C013–C017](../tests/e2e/physical-lan-checks.md).
