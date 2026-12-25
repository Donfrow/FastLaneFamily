# FastLaneFamily workspace instructions

## Game versions

Always default new local games and network rooms to the latest release, currently **V2.4**. Add releases newest first in `packages/game-core/releases.ts`. Keep earlier releases selectable in local and network setup. Preserve the original Git tags `V2` at `9540739` and `V2.1` at `77fe98c`. Keep the original `V2.2` at `068d99f` and the pre-redesign `V2.2-backup` at `b95ea9f`. Do not move these tags or silently upgrade existing rooms. Existing rooms without a game version use V2. Players, reconnecting clients and TV displays follow the room's version.

Use `isV23()` and `html[data-release="2.3"]` for the new districts. Use `mapAtlas()` for coordinates. Change geometry in `tools/compact-town.mjs` and regenerate with `npm run map:generate`. Keep the V2.2 atlas intact. Keep the game version separate from economy rules and the opening profile. Verify all selectable versions before release. See [version notes](docs/VERSIONS.md).

## Public access

Never activate the Cloudflare Tunnel for `play.fewster.org` unless Brent explicitly instructs you to activate it for that specific occasion. This applies to starting or restarting the tunnel connector or its public audit proxy, enabling the Docker Compose `public` profile, and any other action that makes the game publicly reachable through Cloudflare. Keep the public services stopped during builds, deployments, restarts, troubleshooting, and verification unless Brent has explicitly requested activation. Prior activation does not authorize a later activation.

Record every activation in the log below as soon as it occurs or is discovered. Include the activation date, time, and time zone, the reason it was activated, and who or what started it. Reference Brent's explicit request if one exists. If an assistant activated the tunnel without Brent's explicit authorization, state that clearly and document why the assistant took that action. If any detail cannot be verified, mark it as unknown. This logging requirement grants no permission to activate the tunnel.

## Cloudflare Tunnel activation log

- December 17, 2026, 9:57:52 a.m. EST — The tunnel registered with Cloudflare. The trigger, reason, and authorization could not be verified. The tunnel was stopped at 10:32:34 p.m. EST at Brent's explicit request.
