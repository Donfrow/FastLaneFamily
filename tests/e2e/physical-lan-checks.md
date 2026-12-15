# Physical LAN verification

Run these five checks from the [published FastLaneFamily entry](https://192.168.4.219:17442/) using a fresh test room and test player names. Put the host and controllers on the same private LAN. Set up each device using the public CA and the [Docker certificate instructions](../../deploy/docker/README.md). Record the device model, OS, browser version, and whether the first normal load succeeded without a certificate warning. Keep credentials, recovery codes, and private controller state out of recordings shared beyond the QA team.

## C013 · iPhone Safari

1. In native Safari, enter a room code and test player name in portrait. Verify the software keyboard leaves the input and its action reachable.
2. Start play. Enable **Confirm Travel Destination** in **Phone → Game Settings**. Open a travel review from the VGA map and select an available travel mode with a quoted fare. Record the destination, selected mode, time, fare, and pre-trip cash.
3. Rotate the actual phone to short landscape with the review open. Check that the panel moves to the side with the same selection, amounts, and reachable buttons. Confirm once. Capture the final position, fare, and hours after the trip. Reload and verify the same settled values.

## C014 · Android Chrome

1. Play on a physical phone or tablet in native Chrome. Open a purchase review and record the item, amount, and pre-purchase cash.
2. Rotate with that review open. Turn off Wi-Fi and make sure a mobile data connection is not supplying an alternate path. Re-enable Wi-Fi promptly so the controller resumes its authenticated seat during the reconnect grace period. If the seat drops, record the explicit recovery separately and repeat the brief-loss case.
3. In the resumed controller, verify the held item and amount. Confirm once. Check the receipt, difference in cash, and inventory or meal count. Reload to confirm the purchase was booked once.

## C015 · Tablet keyboard and dock

1. On an iPad or Android tablet, open the branch savings panel. Type `22.19` into the transfer amount with the device's native software keyboard.
2. Rotate while that keyboard is visible. Verify the focused input and typed amount survive, then open the numeric review and read `$22.19`. Confirm once and read the current venue receipt.
3. Close the panel, reach the in-map End Week action, and verify that the tablet can settle and advance normally. Record orientation, whether the keyboard remained open during rotation, and the cash and savings change.

## C016 · TV at viewing distance

1. Use a dedicated nonplaying host and three separate controller devices. Put the clean TV view on the physical TV and retain the host panel for moderation. Record the TV model, visible resolution, screen size, and actual seating distance.
2. With town seed `42`, play through the Week 2 Main Street protest briefing and return to live movement. From the stated seat, read the headline, a road closure, and each named player's position or direction while all three controllers are playing. Check that busy roster areas leave the map legible.
3. On the host, open the kick confirmation for a test seat and cancel it while the map stays visible. Verify the clean TV continues to show the same live route and public phase. Check that neither public view displays a controller's cash, remaining hours, or purchase receipt.

## C017 · Controller sleep and recovery

1. Reuse the dedicated host room. Enable **Confirm Travel Destination** on the physical controller, then choose a long route. Record current cash and hours, and record the review's time and fare. Use a second operator to sleep the controller as soon as Confirm Trip starts live movement.
2. From the host or TV, record the controller's pawn moving before sleep and the authoritative arrival while the controller stays asleep. Record device evidence of suspension. The device or OS sleep state must be observed separately from a hidden browser tab or stopped animation.
3. Wake the controller and reconnect. If it dropped from the room, select its original seat explicitly and obtain host approval. Compare destination, changed hours, fare, and receipt against the initial review. Reload once to confirm the state was reconciled without another debit.

Close the test room after recording results. For each milestone record the build, equipment, start and settled values, observed behavior, and any unmet condition. Use [milestone evidence](../../docs/NEXT-50-BUILD-MILESTONES.md) to record the pass or keep the gate open.
