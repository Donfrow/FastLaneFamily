# FastLaneFamily workspace instructions

Never activate the Cloudflare Tunnel for `play.fewster.org` unless Brent explicitly instructs you to activate it for that specific occasion. This applies to starting or restarting the tunnel connector or its public audit proxy, enabling the Docker Compose `public` profile, and any other action that makes the game publicly reachable through Cloudflare. Keep the public services stopped during builds, deployments, restarts, troubleshooting, and verification unless Brent has explicitly requested activation. Prior activation does not authorize a later activation.

Record every activation in the log below as soon as it occurs or is discovered. Include the activation date, time, and time zone, the reason it was activated, and who or what started it. Reference Brent's explicit request if one exists. If an assistant activated the tunnel without Brent's explicit authorization, state that clearly and document why the assistant took that action. If any detail cannot be verified, mark it as unknown. This logging requirement grants no permission to activate the tunnel.

## Cloudflare Tunnel activation log

- December 17, 2026, 9:57:52 a.m. EST — The tunnel registered with Cloudflare. The trigger, reason, and authorization could not be verified. The tunnel was stopped at 10:32:34 p.m. EST at Brent's explicit request.
