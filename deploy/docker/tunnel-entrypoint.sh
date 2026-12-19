#!/bin/sh
set -eu

# Set the default policy before adding allow rules or starting the tunnel.
test "$(cat /proc/sys/net/ipv6/conf/all/disable_ipv6)" = 1
iptables -w -P OUTPUT DROP
iptables -w -P INPUT DROP
iptables -w -P FORWARD DROP

iptables -w -A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
run_unprivileged() {
  uid="$1"
  shift
  exec setpriv --reuid "$uid" --regid "$uid" --clear-groups \
    --bounding-set=-all --inh-caps=-all --ambient-caps=-all --no-new-privs "$@"
}

if [ "${1:-}" != network ]; then
  for resolver in 1.1.1.1 1.0.0.1; do
    iptables -w -A OUTPUT -p udp -d "$resolver" --dport 53 -j ACCEPT
    iptables -w -A OUTPUT -p tcp -d "$resolver" --dport 53 -j ACCEPT
  done
fi

if [ "${1:-}" = network ] || [ "${1:-}" = public ]; then
  if [ "$1" = network ]; then
    iptables -w -A INPUT -i eth0 -p tcp --dport 8443 --syn -j ACCEPT
    iptables -w -A OUTPUT -o eth0 -p tcp -m conntrack --ctstate ESTABLISHED --ctdir REPLY -j ACCEPT
  else
    iptables -w -A INPUT -i eth1 -s 172.30.252.3 -p tcp --dport 8443 --syn -j ACCEPT
    iptables -w -A OUTPUT -o eth1 -d 172.30.252.3 -p tcp -m conntrack --ctstate ESTABLISHED --ctdir REPLY -j ACCEPT
  fi
  iptables -w -A OUTPUT -o eth1 -p tcp -d 172.30.252.2 --dport 8443 -j ACCEPT
  umask 077
  cat /run/fastlane/leaf.crt /run/fastlane/leaf.key > /tmp/fastlane-ingress.pem
  chown 1000:1000 /tmp/fastlane-ingress.pem
  run_unprivileged 1000 node /app/run-ingress.mjs "$1"
fi

test "${1:-}" = tunnel
# The Cloudflare route refers to this path for verified origin TLS.
cp /run/fastlane/ca.crt /tmp/fastlanefamily-ca.crt
chmod 0444 /tmp/fastlanefamily-ca.crt
iptables -w -A INPUT -i lo -j ACCEPT
iptables -w -A OUTPUT -o lo -j ACCEPT
iptables -w -A OUTPUT -p tcp -d 172.30.252.5 --dport 8443 -j ACCEPT

# Cloudflare's global IPv4 tunnel endpoints, excluding optional services.
for edge in \
  198.41.192.167 198.41.192.67 198.41.192.57 198.41.192.107 198.41.192.27 \
  198.41.192.7 198.41.192.227 198.41.192.47 198.41.192.37 198.41.192.77 \
  198.41.200.13 198.41.200.193 198.41.200.33 198.41.200.233 198.41.200.53 \
  198.41.200.63 198.41.200.113 198.41.200.73 198.41.200.43 198.41.200.23
do
  iptables -w -A OUTPUT -p tcp -d "$edge" --dport 7844 -j ACCEPT
done

# Permanently remove namespace administration from the running connector.
run_unprivileged 65532 cloudflared tunnel --no-autoupdate --protocol http2 --edge-ip-version 4 \
  run --token-file /run/tunnel-token/token
