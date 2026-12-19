FROM cloudflare/cloudflared@sha256:cfe98613e211b393c5dd7dfd7adc4d302a16d87d7601b5f193edf343cc1e0254 AS cloudflared
FROM alpine:3.23 AS firewall

RUN apk add --no-cache iptables setpriv
COPY tunnel-entrypoint.sh /usr/local/bin/tunnel-entrypoint
RUN sed -i 's/\r$//' /usr/local/bin/tunnel-entrypoint

ENTRYPOINT ["/bin/sh", "/usr/local/bin/tunnel-entrypoint"]

FROM firewall AS tunnel
COPY --from=cloudflared /usr/local/bin/cloudflared /usr/local/bin/cloudflared

FROM alpine:3.23 AS geo_data
ADD --checksum=sha256:9d04994aff5295a26485012de9ef78510b62d2855f23b770f6934235afc12ae4 https://download.db-ip.com/free/dbip-city-lite-2026-12.mmdb.gz /tmp/dbip-city.mmdb.gz
RUN gunzip /tmp/dbip-city.mmdb.gz

FROM node:24.24.0-alpine AS network
RUN apk add --no-cache iptables setpriv haproxy
WORKDIR /app
COPY audit/package.json audit/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --from=geo_data --chmod=0444 /tmp/dbip-city.mmdb /app/dbip-city.mmdb
COPY audit/*.mjs audit/haproxy.cfg ./
COPY tunnel-entrypoint.sh /usr/local/bin/tunnel-entrypoint
RUN sed -i 's/\r$//' /usr/local/bin/tunnel-entrypoint /app/haproxy.cfg \
    && mkdir /app/connection-audit \
    && chown node:node /app/connection-audit \
    && chmod 0700 /app/connection-audit
ENTRYPOINT ["/bin/sh", "/usr/local/bin/tunnel-entrypoint"]
