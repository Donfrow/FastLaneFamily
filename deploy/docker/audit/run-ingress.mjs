import { spawn } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import maxmind from 'maxmind';
import { auditDay, normalizeIP, openAudit, rollup } from './audit-store.mjs';

const pending = new Map();
const local = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) local.addSubnet(address, prefix);
const publicIPv6 = new BlockList();
publicIPv6.addSubnet('2000::', 3, 'ipv6');
const resolver = new Resolver({ timeout: 1200, tries: 1 });
resolver.setServers(['1.1.1.1', '1.0.0.1']);
const publicIngress = process.argv[2] === 'public';
let geoDatabase;
let lastWarning = -Infinity;

function warn(message, error) {
  if (Date.now() - lastWarning < 60_000) return;
  lastWarning = Date.now();
  console.error(message, error.code ?? error.name);
}

function countryCode(value) {
  return /^[A-Z]{2}$/.test(value) && value !== 'XX' ? value : null;
}

function locationText(value) {
  return typeof value === 'string' ? value.replace(/[\p{C}]/gu, '').slice(0, 80) || null : null;
}

function record(line) {
  const [tag, ingress, rawIP, country] = line.split('|', 4);
  if (tag !== 'conn' || (ingress !== 'network' && ingress !== 'cloudflare')) return;
  // Keep the SQLite key so new requests roll up with historical entries.
  const source = ingress === 'network' ? 'lan' : ingress;
  const ip = normalizeIP(rawIP) ?? '?';
  const now = Date.now();
  const day = auditDay(now);
  const key = source + '|' + ip + '|' + day;
  const existing = pending.get(key);
  if (existing) {
    existing.last = now;
    existing.count += 1;
  } else if (pending.size < 2048) {
    pending.set(key, { source, ip, day, first: now, last: now, count: 1, country: countryCode(country) });
  }
}

function isPublic(ip) {
  const family = isIP(ip);
  return family === 4 ? !local.check(ip) : family === 6 && publicIPv6.check(ip, 'ipv6');
}

function geoReader() {
  const file = fileURLToPath(new URL('./dbip-city.mmdb', import.meta.url));
  geoDatabase ??= maxmind.open(file).catch(error => {
    warn('Could not open the offline geolocation database', error);
    return null;
  });
  return geoDatabase;
}

async function enrich(db, ip) {
  let country = null;
  let region = null;
  let city = null;
  let hostname = null;
  if (isPublic(ip)) {
    const [reader, hosts] = await Promise.all([
      geoReader(),
      resolver.reverse(ip).catch(() => []),
    ]);
    const info = reader?.get(ip);
    country = countryCode(info?.country?.iso_code ?? info?.country_code);
    region = locationText(info?.subdivisions?.[0]?.names?.en ?? info?.state1);
    city = locationText(info?.city?.names?.en ?? info?.city);
    hostname = hosts.find(name => /^(?=.{1,253}\.?$)[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.?$/i.test(name))
      ?.replace(/\.$/, '').toLowerCase() ?? null;
  }
  db.prepare(`
    UPDATE connections SET country = coalesce(country, ?), region = ?, city = ?,
      hostname = ?, lookup_at = ?
    WHERE source = 'cloudflare' AND ip = ?
  `).run(country, region, city, hostname, Date.now(), ip);
}

process.umask(0o077);
let db;
try {
  db = openAudit();
  rollup(db, []);
} catch (error) {
  warn('Could not initialize the connection audit', error);
}

const proxy = spawn('haproxy', ['-db', '-f', '/app/haproxy.cfg'], { stdio: ['ignore', 'pipe', 'inherit'] });
createInterface({ input: proxy.stdout, crlfDelay: Infinity }).on('line', record);

function flush() {
  try {
    db ??= openAudit();
    rollup(db, pending.values());
  } catch (error) {
    warn('Could not write connection audit entries', error);
  } finally {
    pending.clear();
  }
}

let lookupRunning = false;
let latestPrune = Date.now();
const timer = setInterval(async () => {
  if (pending.size || Date.now() - latestPrune >= 60 * 60 * 1000) {
    flush();
    latestPrune = Date.now();
  }
  if (!publicIngress || !db || lookupRunning) return;
  lookupRunning = true;
  try {
    const row = db.prepare(`
      SELECT ip FROM connections WHERE source = 'cloudflare' AND ip != '?' AND lookup_at IS NULL
      ORDER BY last_seen DESC LIMIT 1
    `).get();
    if (row) await enrich(db, row.ip);
  } catch (error) {
    warn('Could not complete a connection lookup', error);
  } finally {
    lookupRunning = false;
  }
}, 1000);

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => proxy.kill(signal));
proxy.on('error', error => {
  warn('Could not launch the ingress proxy', error);
  proxy.kill();
  process.exit(1);
});
proxy.on('close', (code, signal) => {
  clearInterval(timer);
  if (pending.size) flush();
  process.exit(code ?? (signal === 'SIGTERM' || signal === 'SIGINT' ? 0 : 1));
});
