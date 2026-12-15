# FastLaneFamily V2 UI design parity milestones

This follow-up records newly verified behavior from the [full VGA UI design audit](UI-DESIGN-PARITY.md). Earlier checks already counted in the [Office and venue exit ledger](WAVE-G-SOFTWARE-MILESTONES.md) retain their existing IDs.

**18 software milestones passed.**

| ID | Verified outcome |
| --- | --- |
| H001 | The active map's Destination list offers all 34 venues in the six district groups, with current location, home and workplace marked for that seat. |
| H002 | Current Location opens the occupied venue without spending cash or time. |
| H003 | Keyboard activation from the destination picker uses the ordinary map travel review. Cancel restores the selected venue and Go button focus without a debit. |
| H004 | At 320×700 CSS pixels, touch reaches Wallymart and Corner Stop directly on the map, and the destination picker remains operable. |
| H005 | Phone opens a standalone Current Stats app on a working Basic phone with no active plan. |
| H006 | A dead phone battery blocks the Current Stats values. Replacing it restores access. |
| H007 | A real purchase updates private Health and Happiness in the HUD and Current Stats, with percentage Health formatting and accessible meters. |
| H008 | Show state values hides the private HUD meters while leaving the Current Stats app available and a peer browser's device setting unchanged. |
| H009 | Show stat info independently controls the score breakdown while base targets and current values remain available. |
| H010 | Closing Current Stats through Back or Escape returns keyboard focus to its Phone launcher. |
| H011 | Show job requirements starts off and independently displays eligibility information in the Office and remote listings without charging for the display. |
| H012 | Show job descriptions starts off and independently displays descriptions in the Office and remote listings. Its setting remains local to the browser. |
| H013 | New Game from the active one-screen Phone opens a draft. Cancel preserves the existing receipt and match, and Start replaces that match through a fresh private Ready gate. |
| H014 | A completed one-screen match shows the final week and the four score-to-target ratios for both tested seats. The results projection is available only for completed one-screen matches. |
| H015 | New Game from one-screen results keeps the result behind the draft. Escape restores it and focus, and Start can open a different match. |
| H016 | The private HUD leaves map hit targets exposed in short landscape. Real Chromium touch reaches Bovine University at 844×390 and 640×320 CSS pixels. Firefox also keeps its native zoom and landscape entry usable. |
| H017 | Current Stats uses the VGA handset bezel, blue screen, title bar and two-by-two score cards. Independent comparison verified the desktop and narrow layouts, and the Back and Close controls stayed reachable at 320 px. |
| H018 | After closing a LAN venue, the district selector waits until the venue exit settles. An alternating browser can move from Dollarish to the Employment Office, apply and unlock the Stockroom Clerk shift, then hand off with the outcome kept private. |

Staged evidence uses the normal entry and disposable databases. [Phone](../tests/e2e/phone-scores.test.mjs) · [Destination, New Game and preferences](../tests/e2e/v1-ui-preferences.test.mjs) · [Results and setup](../tests/e2e/news-setup.test.mjs) · [Rules](../tests/fixtures/game-core.test.mjs)

## Release verification

- TypeScript and the compiled build passed. All 237 fixture tests passed, including the SQLite restart and restore test over direct loopback.
- The staged browser suites passed 12 mode and privacy tests, 20 Office, navigation, Phone, setup and preferences tests, and four audio and portrait tests. The final artifact, after the Phone title spacing adjustment, passed the three main mode journeys again and six focused Phone and Office cases. It also passed all three final venue and public privacy tests, including visits to all 34 locations at desktop and phone sizes.
- One-screen and two-browser alternating play completed two weeks. A dedicated host and three simultaneous controllers completed two weeks. The public host and TV omitted private player data. Both applicants in the contested Office case spent 120 minutes, and one was hired.
- The existing `fastlanefamily` Compose app was replaced with zero active players at the immediate preflight. The `fastlanefamily_network` and `fastlanefamily_data` identities, 16 unrelated containers, eight networks, and 235 volumes were preserved.
- Published image `sha256:d55a21c2118c5864f8dff9a1eceb8b4822428fda12014f3b909a5b58fc62700d` is healthy. The game CA verified HTTPS, all 426 compiled assets matched by SHA-256, and all 32 server, game-core and package files matched. The three published asset checks covered entry paths, Linux filename behavior and MP3 seeking.

[Launch the published game](https://192.168.4.219:17442/) and select **Play on one screen**, **Take turns on two browsers**, or **Play at the same time**. The [UI audit](UI-DESIGN-PARITY.md) lists the remaining visual and behavioral gaps. Physical checks C013–C017 remain open.
