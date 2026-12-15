FROM cloudflare/cloudflared@sha256:cfe98613e211b393c5dd7dfd7adc4d302a16d87d7601b5f193edf343cc1e0254 AS cloudflared
FROM alpine:3.23 AS firewall

RUN apk add --no-cache iptables setpriv
COPY tunnel-entrypoint.sh /usr/local/bin/tunnel-entrypoint
RUN sed -i 's/\r$//' /usr/local/bin/tunnel-entrypoint

ENTRYPOINT ["/bin/sh", "/usr/local/bin/tunnel-entrypoint"]

FROM firewall AS tunnel
COPY --from=cloudflared /usr/local/bin/cloudflared /usr/local/bin/cloudflared

FROM firewall AS lan
RUN apk add --no-cache socat
