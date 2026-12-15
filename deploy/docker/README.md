# FastLaneFamily on Windows Docker Desktop

The game is available through `https://play.fewster.org/lan` and on the private LAN at `https://192.168.4.219:17442/lan`. One host browser drives the TV. Each player uses the room code shown on the TV.

## Launch on Windows

The workspace deployment uses `https://192.168.4.219:17442/lan`. For another machine, substitute its address on the private LAN and an available TCP port. A newly configured endpoint needs a leaf certificate for that address.

The Compose project is `fastlanefamily`. It uses the `fastlanefamily_data` volume for saved games and the external `fastlanefamily_tunnel_token` volume for the Cloudflare credential. On a new install, provision the existing named tunnel credential into that volume as `/token` with owner UID and GID 65532 and mode 0400. The Cloudflare route targets `https://fastlanefamily:8443` and verifies the origin with the LAN certificate address as the origin server name and `/tmp/fastlanefamily-ca.crt` as the CA pool. The game image uses Node.js 24 on Alpine, installs production dependencies from the lockfile, and copies the locally built web client.

From the workspace root, with Docker Desktop running and project dependencies installed:

```powershell
$docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
npm.cmd run build
& .\deploy\docker\New-FastLaneTls.ps1 -LanAddress 192.168.4.219 -LanPort 17442
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml config
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml up -d --build --wait
```

The certificate script uses OpenSSL from Git for Windows by default. Pass `-OpenSslPath` to select a different OpenSSL installation. It creates a local CA and a server certificate in `deploy/docker/tls/`. For direct LAN play, install and trust only the public `ca.crt` on each device. The server private key is mounted read-only. The CA signing key stays on the Docker machine.

For controllers unable to reach the LAN address, check that the devices share the same reachable private network, including any Wi-Fi client isolation setting. If Windows Firewall requires a rule, restrict the inbound TCP port to the private profile, the intended interface address, and the local subnet. Keep the router’s WAN port forwarding disabled.

## Container networking

The game has no published ports and is attached only to an isolated Docker bridge with no default route. The LAN relay publishes the configured private Windows address, forwards TLS to the game, and can send back traffic for existing LAN connections. Its only permitted new connection is to the game's HTTPS port.

The tunnel connector has no published ports. Its outbound rules permit the game's HTTPS port, Cloudflare's public DNS resolvers, and the documented global IPv4 tunnel endpoints on TCP 7844. Both the relay and the connector apply default-drop rules before starting and then run without Linux capabilities. Review the [Cloudflare tunnel endpoint list](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/) when updating the connector image.

After changing the network configuration, verify HTTPS at both game addresses. From the game container and each ingress container's network namespace, also check that new connections to the Windows Docker Desktop host address, the Windows LAN address, and the LAN gateway fail.

To check the TLS endpoint from the host without changing its trust store:

```powershell
curl.exe --cacert .\deploy\docker\tls\ca.crt --ssl-revoke-best-effort https://192.168.4.219:17442/healthz
```

The Windows revocation option permits offline CA verification. The command still checks the certificate chain and LAN address.

To restart the game service while keeping its database:

```powershell
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml restart app
```

## Original LAN deployment verification on December 2, 2026

- Docker Engine 29.10.1 and Compose 5.8.1 created the isolated service, network, and data volume. The preflight found no collisions. The 1,984 unrelated container, network, volume, and image inventory records matched before and after setup.
- The game service is bound to the Windows private interface at `192.168.4.219:17442`. The container runs as the unprivileged `node` user. The host received HTTP 200 from both `/healthz` and `/lan` with the issued CA and LAN address verified.
- An actual Compose restart retained the container and mounted database. Host and player credentials reopened their HTTPS and WSS sessions. The week, player cash, hours, and ledger survived, and replayed fare, meal, and End Week commands returned their original receipts. Rebuilding the final image preserved the dedicated data volume.
- The physical TV and separate Wi-Fi devices remain unverified. The automation used separate browser contexts, and the workspace CA has yet to be trusted on participating devices.
