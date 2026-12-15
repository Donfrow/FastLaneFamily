# V1 VGA reference capture

The snapshot preserves the working-tree VGA edition of Fewsters in the Fast Lane reviewed on December 2, 2026. Its source was `C:\Users\brent\Documents\FewstersInTheFastLane`, based on Git commit `61082dabe694f35ff98f11c510bae85fa9be26d1` plus local modifications and additions. No files in that source tree were changed.

The [live entry](v1/fewsters-in-the-fast-lane-vga.html) retains the V1 directory structure. The snapshot includes its scripts and styles, layered portraits, product art, the VGA atlas and its generated district layouts, and the runtime MP3 set. This includes working-tree additions such as Pawn Again and newer district art. The copied location and atlas trees also carry their adjacent art variants so dynamically named files retain their original paths.

Every one of the 697 copied files matched the SHA-256 of its V1 source. The published [checksum list](v1/SHA256SUMS) excludes itself and has SHA-256 `d43503158d1e2ed9ad6d6d5c2a63e0a4b2cd33fe28f68faae1d40a47415c9922`.

From the V2 workspace root, run `node tests/e2e/v1-reference.mjs` after installing the project dependencies. The test serves the frozen game on loopback and starts headless Chrome. Set `FASTLANE_WRITE_V1_MANIFEST=1` to regenerate the [source registry](../tests/fixtures/v1-registry.json), and set `FASTLANE_QA_SCREENSHOTS` to a local folder to save the browser captures.

## Browser evidence

- The real VGA entry booted with two seats. The browser followed in-map links across all six district views, traveled to Dollarish and Corner Stop, opened layered portrait panels, returned from the phone to Dollarish, inspected Corner Stop’s crackers, and completed the purchase. It served 236 distinct resources with no browser or HTTP errors. [Dollarish screenshot](../tests/evidence/v1/v1-dollarish-desktop.png) · [Corner Stop screenshot](../tests/evidence/v1/v1-corner-stop-desktop.png)
- Chrome decoded and advanced the intro and Dollarish MP3 playheads. The independent browser smoke also observed the Corner Stop track playing. Headless playback was muted. Subjective sound levels and physical speakers were outside this run. [Independent smoke](../tests/e2e/reference.test.mjs)
- The extraction recorded 34 venues, 135 catalog rows, 20 films, 20 costumes, 44 courses, and 160 jobs. All 612 resolved literal and generated paths matched the case of entries in the snapshot. Coverage includes rotating catalog thumbnails, layered portraits, map art and blended sprites, dancer frames, and audio. The loopback server enforces exact path spelling even on Windows. [Source registry](../tests/fixtures/v1-registry.json)

## Gaps and differences

- V1's map includes the week HUD, cash, time, health, work, food, home, university, phone and city-map controls. V1's End Week is in the sidebar, and the separate overview and district menu elements sit outside the atlas. In-map road signs provide additional district navigation. The approved V2 plan moves End Week into the map and uses a Ready gate before each multiplayer private turn.
- The V1 smoke exercised desktop Chrome with reduced motion. Physical touch, rotation, remaining venue paths, speaking frame alignment, all individual audio cues, additional runtime branches, and full system parity are still open. Exact-case checking approximates Linux path resolution. This reference was served on Windows.
