import { parseArgs } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { databaseFile, easternTimeZone, normalizeIP, rowLimit } from './audit-store.mjs';

const { values } = parseArgs({ options: {
  ip: { type: 'string' }, limit: { type: 'string', default: '100' },
  json: { type: 'boolean' }, help: { type: 'boolean' },
} });
if (values.help) {
  console.log('Usage: node /app/connection-report.mjs [--ip ADDRESS] [--limit 100] [--json]');
  process.exit(0);
}
const ip = values.ip && normalizeIP(values.ip);
const limit = Number(values.limit);
if ((values.ip && !ip) || !Number.isInteger(limit) || limit < 1 || limit > rowLimit) {
  throw new Error('Provide a valid IPv4/IPv6 address and a limit from 1 to ' + rowLimit);
}
const db = new DatabaseSync(databaseFile, { readOnly: true });
db.exec('PRAGMA busy_timeout = 1000');
const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: easternTimeZone, year: 'numeric', month: 'short', day: '2-digit',
  hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
});
const result = db.prepare(`
  SELECT * FROM connections WHERE (? IS NULL OR ip = ?) ORDER BY last_seen DESC LIMIT ?
`).all(ip || null, ip || null, limit).map(row => ({
  source: row.source === 'lan' ? 'network' : row.source,
  ip: row.ip === '?' ? null : row.ip,
  hostname: row.hostname,
  city: row.city,
  region: row.region,
  country: row.country,
  firstSeenEastern: eastern.format(row.first_seen),
  lastSeenEastern: eastern.format(row.last_seen),
  firstSeenUTC: new Date(row.first_seen).toISOString(),
  lastSeenUTC: new Date(row.last_seen).toISOString(),
  requests: row.requests,
}));
db.close();
if (values.json) console.log(JSON.stringify(result, null, 2));
else if (result.length) console.table(result, [
  'source', 'ip', 'hostname', 'city', 'region', 'country', 'firstSeenEastern', 'lastSeenEastern', 'requests',
]);
else console.log('No matching connections.');
