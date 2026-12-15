# VGA shop and building interfaces

[Dollarish](fewsters-in-the-fast-lane-vga.html) is the layout baseline. Hops and Scotch and Corner Stop show how to give a building its own artwork while keeping the shared layout and interactions. Use this standard for new building interfaces. Retail uses the catalog described below. A bank, hospital, university, employment office, or other service location uses the common shell and arranges its own actions, choices, and results inside it.

## Shared window

- Center the window on the main map, including when the map is rectangular. Use the current Dollarish footprint and responsive behavior. The window can cover buildings but must stay inside the map, with some map still visible.
- Keep exposed building and district links clickable while the window is open. Use the standard movement and travel review when a link is clicked. The large X in the top-right closes the window and leaves the character at the current location.
- Keep the building window open behind the phone so closing Game Settings and the phone returns the player to the same building view.
- Keep the header for the building name and applicable status, the left rail for categories and actions, the center for the catalog or service, and the right rail for the NPC portrait, preview, and details.
- Put the latest purchase confirmation below the categories and above the venue actions. Use the shared opaque background and high-contrast text so the confirmation stays readable in every venue. Include the price and any storage or installation information that applies. Let the confirmation grow to show all its text when space allows and scroll when the text exceeds the available height.
- Put eligible location actions at the bottom of the left rail in this order.
  1. Eat From Garbage
  2. Work or Study, as applicable
  3. Relax
- At Bovine University, group courses by prerequisite depth and put Study beside each unfinished course name. Show a compact level count for courses in progress. A checkmark replaces Study and the level count when the course is complete, including in the Completed category. The course name opens the lower-right details pane with tuition, prerequisites, and study time when **Show action times** is enabled. Keep eligible Work in the left rail.
- In the VGA track view, **Show education tree** reveals the connector lines. Selecting a course highlights its prerequisite courses and the connecting paths when lines are visible. The details pane shows each direct prerequisite with its completion status and a control to inspect it. Show **Study** beside prerequisites the player can study and refresh their progress in place.
- At Lucky Strike Casino, let players enter the wager beside the game controls, and update the payout and action price as they edit it. Show progress toward a free buffet on the casino floor and show **Free** on the buffet action when it can be redeemed.
- Keep the right rail visible before selection. Reserve its lower area for item details or action results and leave it empty until there is something to show. Eat From Garbage puts its result there and shows the shared garbage-can thumbnail in the preview above it.
- When an action uses the last of the week’s hours, play the end-of-time sound and keep the building open. Allow purchases and actions that use no time. Settle the week when the player leaves the building.

## VGA artwork

- Use the building as it appears on the live district map as the palette and materials reference for the window. Carry its siding, masonry, sign, or trim into the frame and surfaces. Use the map's detailed pixel clusters and restrained dithering. Check text contrast for unselected categories, selected categories, item names, prices, and result text.
- Match new retail thumbnails to the existing inventory art. Use [Corner Stop's crackers](location-art/corner-stop-products/corner-crackers.png) for packaged goods, [Best Buyish's laptop](location-art/best-buyish-products/best-laptop.png) for hard goods, and [Threads' casual clothes](location-art/threads-products/threads-casual.png) and [business suit](location-art/threads-products/threads-business.png) for garments. Use a three-quarter product view where it helps show depth, with fine edges, gradual shading, and highlights that show the material. For clothing, show fabric folds and seams and group outfit pieces into one compact product view.
- Give each retail catalog entry its own transparent VGA PNG, including items shared with other stores. Use the exact catalog ID as the filename, with the art in that venue's folder. Center the object on a 192 × 128 transparent canvas. Use most of the available space, keep the whole silhouette visible, and remove unintended colored fringes. Match package names and lettering to the item. Keep the artwork readable at the size it appears in the game.

## Required portrait layers

Every new or revised interface with a character portrait must render its background and character as separate assets. Use Wallymart’s checkout scene as the reference. Split any existing combined artwork when revising that building’s portrait.

Use semi-realistic VGA pixel portraits with natural facial proportions, visible square pixels, stepped shading, and subtle checkerboard dithering. Match the [WallyMart](location-art/wallymart-employee.png) and [Best Buyish](location-art/best-buyish-employee.png) clerks for the look of a 1990s point-and-click adventure game. For portraits based on photos, preserve the person's likeness and natural expression.

Use [Poutine Palace](location-art/poutine-palace-employee.png) and [Budtenders](location-art/budtenders-employee.png) as additional references for warm color ramps and clear pixel clusters. Vary head angles and gaze across characters, including forward-facing poses, slight tilts, and shallow turns to either side. Check that facial features stay readable at the phone preview size.

1. **Venue background.** Save a complete, person-free PNG that looks finished on its own, including the area normally covered by the character. Match the storefront and leave the center clear for a face and shoulders. Keep fixed scenery in this layer and omit visible lamps and halos.
2. **Employee portrait.** Save the default employee as a transparent PNG on the same 3:2 canvas. Center the face and shoulders and leave the area around the silhouette transparent. Render the portrait section’s bottom border in the interface.
3. **Speaking frame, when used.** Save a separate transparent PNG with the exact dimensions and pixel origin of the final employee portrait. The frame is drawn over the resting portrait when the employee speaks.

### Draw and check the speaking frame

1. Open the final in-game portrait at native resolution on a locked layer. Draw the speaking pose above it, keeping the mouth corners, upper lip, and head angle in register. Use one small, continuous change to the opening or lower lip. Follow the original lip line and sample the portrait's lip and shadow colors. If teeth show, keep one aligned row. Redraw the lip and mouth opening as a single shape. Avoid stretching or shifting bands of the original face, which can split lips or duplicate teeth.
2. Export the overlay on the full portrait canvas with only the changed pixels visible. Toggle the speaking layer over the resting portrait at an integer zoom. The eyes, nose, cheeks, chin, and silhouette should stand still. Rebuild the speaking frame from the revised portrait whenever the portrait changes pose, crop, or scale.
3. In the game, look at both frames at desktop and phone widths. To inspect the speaking frame without rushing, pause the mouth element's animation in browser developer tools while the greeting is visible. Inspect the resting frame at 0 ms and the speaking frame at 200 ms with the shared animation. Toggle between them and watch the loop at normal speed. Check for one coherent lip line, one row of teeth where applicable, and a legible change confined to the mouth. If the face or scenery flickers even though the PNGs line up, compare the rendered position and size of all three layers and test `image-rendering: auto` on them together. Pixelated scaling at a fractional size can produce different sampling as the overlay appears.

Keep the venue background mounted when the portrait changes. When player-selectable portraits are implemented, show a working player’s chosen portrait when another player visits during their week. Use the venue’s default employee as the fallback. Show a speaking layer only if it belongs to the displayed portrait.

## Unstaffed locations

- Use West End Park as the layout reference for unstaffed places such as parks and apartment exteriors. Keep the shared map window, title, and close control, and make the location illustration the main content. Use a person-free PNG with descriptive alt text. The illustration takes the place of the employee portrait and greeting.
- Register the illustration with its image path and alt text in `locationScenery` in [fewsters-vga-edition.js](fewsters-vga-edition.js), keyed by the physical location. For a scenery-led venue such as West End Park, fill the area below the header with the illustration and overlay the venue information and eligible actions in the bottom-left corner. Keep the shared action order. Overlay action previews and results in the shared right-rail position. Let players dismiss them with the result panel's close button or by clicking or tapping the illustration. Omit controls for categories, work, or other services the venue does not offer.
- When the venue offers leasing, home supplies, or another service, keep its controls and cards available in the shared scrollable area. Check both the empty view and the view with supplies before reusing the layout for housing.
- At an apartment, show the exterior and rental offer to visitors. Show the interior to the active resident, with **My Belongings** opening the shared category view. Style that view as a neutral window independent of the apartment or other entry point. Keep Food, Appliances, and Entertainment available even when empty, with item previews and details in the shared right rail. Use the same inventory for the category view and the objects shown in the room so both reflect purchases, deliveries, and moves.
- At home, clicking the working computer on the desk opens its job search, ordering, and banking options in the info pane.
- Players can own several appliances of the same type. Show only the highest-tier owned model where an appliance is drawn in the room. Keep installed and spare appliances available in **My Belongings**.

## Greeting and item preview

- Play one short, funny line from the building's predefined list each time the player enters. A single line is enough for an initial implementation. The full writing target is 20 lines per building. Anchor the bubble to the employee portrait so it can extend over the middle of the window.
- Reuse the shared greeting X and dismissal behavior. The Game settings duration uses whole seconds and defaults to 7. The mouth moves for up to 3.2 seconds, ending sooner when the greeting is dismissed or expires. Honor reduced-motion settings.
- After a purchase, have the clerk say a short line using the same speech bubble. Match the line to food, drinks, appliances, or the general purchase category.
- At Please Wait General, Doctor and Dietician consultations switch only the speaker portrait. The chat bubble contains the speaker’s dialogue. Use the shared bottom-right info pane for treatment results or meal advice, with the cost on its own line. Play the purchase sound when a consultation is paid for. Keep the right rail at its usual width. Dismissing the bubble restores the default portrait and leaves the info pane available until dismissed or replaced.
- At the Employment Office, clicking another job dismisses the previous application bubble and opens the selected job with the same click. Show missing education and experience on separate lines when both apply.
- Put the item preview immediately under the portrait. After a successful purchase, show the purchased item until the player selects another item, changes category, or leaves the venue. With no purchase or selection, rotate through the products in the current category. With a selection, keep its thumbnail and details visible until the player clears it or changes category. Keep the idle preview static with reduced motion enabled.
- Show item names and prices in the catalog rows. Display product artwork in the right-rail preview only.
- At Cinemeh, use a vertical movie poster for each film. Rotate through the visible lineup, pin the selected film's poster, and show the shared garbage thumbnail for a garbage result. Keep film names and prices in the catalog rows.

## Implementation handoff

Before a new interface overhaul, save a pre-change project backup. The Project Manager gives this document to the architect, programmer, graphic designer, writer, and QA tester before implementation. Use its requirements for the proposal, asset handoff, and acceptance checks. Record any venue-specific variation in the proposal.

| Work | Files and integration points |
|---|---|
| Window and employee images | Reuse the shared window and Wallymart’s `.location-portrait-scene` in [the VGA edition](fewsters-in-the-fast-lane-vga.html). Key the portrait and speaking image to the venue with `data-employee-portrait` and `data-employee-mouth`. Give the portrait descriptive alt text and hide the background and speaking layers from assistive technology. |
| Theme | Scope the building's CSS to its storefront ID in [fewsters-vga-edition.css](fewsters-vga-edition.css). Use the shared large-preview sizing at desktop and narrow widths. |
| Greeting and product art | Register the venue in `locationGreetings` and, for retail, `shopProductSpriteDirectories` in [fewsters-vga-edition.js](fewsters-vga-edition.js). Check IDs against the actual [catalog](fewsters-shops.js). Store assets under [location-art](location-art/). |
| Actions and purchases | Reuse the applicable controls and state handling. The retail panel, inspector, and garbage result are in [fewsters-commerce.js](fewsters-commerce.js). Interface work preserves prices, eligibility, movement, and week rules unless the proposal calls for a gameplay change. |

## Verify in the game

- Enter from the live map on desktop and phone. Check centering, map bounds, exposed links, the close X, scroll access, and readable labels.
- Check the resting and speaking frames using the steps above. Open and dismiss the greeting, wait for it to time out, reopen the building, and try reduced motion. The portrait should return to its resting pose when the greeting is dismissed or times out, and stay at rest with reduced motion. Switch between buildings and confirm the next venue shows its own art and greeting.
- Inspect the background with the character hidden. Then substitute a different transparent portrait using the same background file and placement. Check on desktop and phone that the new portrait fits, the background stays in place, and the default employee’s speaking layer is hidden.
- For retail, verify every item that can appear in stock against its thumbnail, including rotating stock. Compare new art with the reference thumbnails at actual desktop and phone preview sizes. Check scale, lighting, edge detail, and whether the item is easy to recognize. Check rotation, selection, details, category changes, and a real purchase. Where available, verify Eat From Garbage, Work or Study, and Relax through their normal controls.
- End a week with the interface open in a shared-device match. Check that the next player starts with their own state and sees a fresh greeting and selection when they enter. Spot-check Dollarish and at least one other themed storefront for regressions.
