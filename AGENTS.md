# FastLaneFamily workspace instructions

## Game versions

Target **V2.2** for new development, defaults and new games unless Brent requests another release. Keep **V2** and **V2.1** selectable in local and network setup. Preserve the original Git tags `V2` at `9540739` and `V2.1` at `77fe98c`. Do not move these tags or silently upgrade existing rooms. Existing rooms without a game version use V2. Players, reconnecting clients and TV displays follow the room's version.

Scope portrait camera changes with `isV22()` and `html[data-release="2.2"]`. Shared V2.1 enhancements apply to both newer versions. Keep the game version separate from economy rules and the opening profile. Verify all three versions before release. See [version notes](docs/VERSIONS.md).

## Public access

Never activate the Cloudflare Tunnel for `play.fewster.org` unless Brent explicitly instructs you to activate it for that specific occasion. This applies to starting or restarting the tunnel connector or its public audit proxy, enabling the Docker Compose `public` profile, and any other action that makes the game publicly reachable through Cloudflare. Keep the public services stopped during builds, deployments, restarts, troubleshooting, and verification unless Brent has explicitly requested activation. Prior activation does not authorize a later activation.

Record every activation in the log below as soon as it occurs or is discovered. Include the activation date, time, and time zone, the reason it was activated, and who or what started it. Reference Brent's explicit request if one exists. If an assistant activated the tunnel without Brent's explicit authorization, state that clearly and document why the assistant took that action. If any detail cannot be verified, mark it as unknown. This logging requirement grants no permission to activate the tunnel.

## Cloudflare Tunnel activation log

- December 17, 2026, 9:57:52 a.m. EST — The tunnel registered with Cloudflare. The trigger, reason, and authorization could not be verified. The tunnel was stopped at 10:32:34 p.m. EST at Brent's explicit request.
