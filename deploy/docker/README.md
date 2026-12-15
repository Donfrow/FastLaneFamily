# FastLaneFamily LAN deployment

One dedicated host browser drives the TV. Each player opens the HTTPS address on their own device and uses the room code shown on the TV. Three players use four devices.

## Launch on Windows

The workspace deployment uses `https://192.168.4.219:17442/lan`. For another machine, substitute its address on the private LAN and an available TCP port. A newly configured endpoint needs a leaf certificate for that address.

The Compose project is `fastlanefamily`. It creates the `FastLaneFamily` container, `fastlanefamily_network`, and `fastlanefamily_data` resources. Before the first deployment, check for those exact names and existing `com.docker.compose.project=fastlanefamily` labels on containers, networks, and volumes. An existing resource requires review before proceeding. The image uses the available `node:22-alpine` base and copies the locally built web client.

From the workspace root, with Docker Desktop running and project dependencies installed:

```powershell
$docker = 'C:\Program Files\Docker\Docker\resources\bin\docker.exe'
npm.cmd run build
& .\deploy\docker\New-FastLaneTls.ps1 -LanAddress 192.168.4.219 -LanPort 17442
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml config
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml up -d --build --wait
```

The certificate script uses OpenSSL from Git for Windows by default. Pass `-OpenSslPath` to select a different OpenSSL installation. It creates a local CA and a server certificate in `deploy/docker/tls/`. Share only the public `ca.crt` with each participating device. Install and enable trust for it using that device’s certificate settings, then open the LAN address over HTTPS. The server private key is mounted read-only. The CA signing key stays on the Docker machine.

For controllers unable to reach the LAN address, check that the devices share the same reachable private network, including any Wi-Fi client isolation setting. If Windows Firewall requires a rule, restrict the inbound TCP port to the private profile, the intended interface address, and the local subnet. Keep the router’s WAN port forwarding disabled.

To check the TLS endpoint from the host without changing its trust store:

```powershell
curl.exe --cacert .\deploy\docker\tls\ca.crt --ssl-revoke-best-effort https://192.168.4.219:17442/healthz
```

The Windows revocation option permits offline CA verification. The command still checks the certificate chain and LAN address.

To restart the game service while keeping its database:

```powershell
& $docker compose --env-file .\deploy\docker\.env -f .\deploy\docker\compose.yaml restart app
```

## Verification on December 2, 2026

- Docker Engine 29.10.1 and Compose 5.8.1 created the isolated service, network, and data volume. The preflight found no collisions. The 1,984 unrelated container, network, volume, and image inventory records matched before and after setup.
- The game service is bound to the Windows private interface at `192.168.4.219:17442`. The container runs as the unprivileged `node` user. The host received HTTP 200 from both `/healthz` and `/lan` with the issued CA and LAN address verified.
- An actual Compose restart retained the container and mounted database. Host and player credentials reopened their HTTPS and WSS sessions. The week, player cash, hours, and ledger survived, and replayed fare, meal, and End Week commands returned their original receipts. Rebuilding the final image preserved the dedicated data volume.
- The physical TV and separate Wi-Fi devices remain unverified. The automation used separate browser contexts, and the workspace CA has yet to be trusted on participating devices.
