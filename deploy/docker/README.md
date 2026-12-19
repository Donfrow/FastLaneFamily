# FastLaneFamily on Windows Docker Desktop

The network game starts on the private network at `https://192.168.4.219:17442/network`. The public URL, `https://play.fewster.org/network`, is available when the Cloudflare tunnel is started manually. One host browser drives the TV. Each player uses the room code shown on the TV.

## Launch on Windows

The workspace deployment uses `https://192.168.4.219:17442/network`. For another machine, substitute its address on the private network and an available TCP port. A newly configured endpoint needs a leaf certificate for that address.

For local network play, start the `FastLaneFamily` game container and the `fastlanefamily-network` relay in Docker Desktop. Both are grouped under the `fastlanefamily` Compose project.

The Compose project uses the `fastlanefamily_data` volume for saved games and the external `fastlanefamily_tunnel_token` volume for the Cloudflare credential. On a new install, provision the existing named tunnel credential into that volume as `/token` with owner UID and GID 65532 and mode 0400. The Cloudflare route targets `https://fastlanefamily:8443` and verifies the origin with the network certificate address as the origin server name and `/tmp/fastlanefamily-ca.crt` as the CA pool. The game image uses Node.js 24 on Alpine, installs production dependencies from the lockfile, and copies the locally built web client.

From the workspace root, with Docker Desktop running and project dependencies installed:

```powershell
$docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
npm.cmd run build
& .\deploy\docker\New-FastLaneTls.ps1 -NetworkAddress 192.168.4.219 -NetworkPort 17442
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml config
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml up -d --build --wait
```

The certificate script uses OpenSSL from Git for Windows by default. Pass `-OpenSslPath` to select a different OpenSSL installation. It creates a local CA and a server certificate in `deploy/docker/tls/`. For direct network play, install and trust only the public `ca.crt` on each device. The server private key is mounted read-only. The CA signing key stays on the Docker machine.

For controllers unable to reach the local network address, check that the devices share the same reachable private network, including any Wi-Fi client isolation setting. If Windows Firewall requires a rule, restrict the inbound TCP port to the private profile, the intended interface address, and the local subnet. Keep the router’s WAN port forwarding disabled.

## Start or stop remote play

The tunnel and its public audit proxy start only when you opt in. Docker Desktop also leaves them stopped after an engine restart, even if they were running before it.

From the workspace root, start remote play with:

```powershell
docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml --profile public up -d tunnel origin_audit
```

Stop remote play with:

```powershell
docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml --profile public stop tunnel origin_audit
```

## Container networking

The game has no published ports and is attached only to an isolated Docker bridge with no default route. The network relay publishes the configured private Windows address and forwards game requests over verified HTTPS. It can reply on existing local network connections, and its only permitted new connection is to the game's HTTPS port.

The tunnel connector has no published ports. Its outbound rules permit the public audit proxy's HTTPS port, Cloudflare's public DNS resolvers, and the documented global IPv4 tunnel endpoints on TCP 7844. The public proxy accepts game requests only from the tunnel connector and can open connections only to the game and Cloudflare's public DNS resolvers for reverse DNS. All three processes apply default-drop rules before starting and then run without Linux capabilities. Review the [Cloudflare tunnel endpoint list](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/) when updating the connector image.

After changing the network configuration, verify local HTTPS and check the public URL while the tunnel is running. From the game container and each ingress container's network namespace, also check that new connections to the Windows Docker Desktop host address, the Windows local network address, and the local network gateway fail.

## Connection history

Run these commands on the Windows host with Docker access:

```powershell
docker exec --user node fastlanefamily-network node /app/connection-report.mjs
docker exec --user node fastlanefamily-network node /app/connection-report.mjs --ip 203.0.113.12
docker exec --user node fastlanefamily-network node /app/connection-report.mjs --limit 10000 --json
```

Each row shows the source, observed IP, reverse-DNS hostname and approximate city, region, and country when available, first and last request times in Eastern time (EST/EDT), and the number of HTTP requests or WebSocket handshakes for that IP on that Eastern calendar day. The JSON report also includes UTC timestamps. Requests counted are those forwarded to the game or handled by its ingress proxy after parsing HTTP. Cloudflare-blocked traffic and failed TLS handshakes may appear only in edge or proxy diagnostics.

For public traffic the proxy trusts the Cloudflare client-IP headers only on the dedicated tunnel path. Local network records contain the address Docker Desktop presents to the network proxy, which can be a host or gateway address if Docker rewrites it. Local network addresses are kept local and are excluded from public reverse DNS and geolocation.

The private `fastlanefamily_connection_audit` Docker volume survives container replacement. The database retains up to 30 Eastern calendar days and the 10,000 most recent IP/day rows, with a 16 MiB SQLite database limit plus its temporary rollback journal. Requests from a repeated source update the same row for that day. Proxy diagnostics are rotated separately.

IP geolocation by [DB-IP](https://db-ip.com/db/download/ip-to-city-lite), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Locations are estimates for the public IP. A VPN, carrier network, or proxy can show its exit location.

To check the TLS endpoint from the host without changing its trust store:

```powershell
curl.exe --cacert .\deploy\docker\tls\ca.crt --ssl-revoke-best-effort https://192.168.4.219:17442/healthz
```

The Windows revocation option permits offline CA verification. The command still checks the certificate chain and local network address.

To restart the game service while keeping its database:

```powershell
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml restart app
```

## Original network deployment verification on December 2, 2026

- Docker Engine 29.10.1 and Compose 5.8.1 created the isolated service, network, and data volume. The preflight found no collisions. The 1,984 unrelated container, network, volume, and image inventory records matched before and after setup.
- The game service is bound to the Windows private interface at `192.168.4.219:17442`. The container runs as the unprivileged `node` user. The host received HTTP 200 from both `/healthz` and `/lan` with the issued CA and local network address verified.
- An actual Compose restart retained the container and mounted database. Host and player credentials reopened their HTTPS and WSS sessions. The week, player cash, hours, and ledger survived, and replayed fare, meal, and End Week commands returned their original receipts. Rebuilding the final image preserved the dedicated data volume.
- The physical TV and separate Wi-Fi devices remain unverified. The automation used separate browser contexts, and the workspace CA has yet to be trusted on participating devices.
