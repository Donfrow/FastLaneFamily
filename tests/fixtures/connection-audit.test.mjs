import assert from 'node:assert/strict';
import test from 'node:test';
import { auditDay, dayMs, normalizeIP, openAudit, rollup, rowLimit } from '../../deploy/docker/audit/audit-store.mjs';

const now = Date.UTC(2026, 11, 15, 17);
const day = auditDay(now);
function connection(ip, time = now, source = 'lan') {
  return { ip, source, day: auditDay(time), first: time, last: time, count: 1, country: null };
}

test('valid IP addresses are canonical and input is not interpreted as an address list', () => {
  assert.equal(normalizeIP('::FFFF:192.168.4.5'), '192.168.4.5');
  assert.equal(normalizeIP('2001:0db8:1::0001'), '2001:db8:1::1');
  assert.equal(normalizeIP('192.168.4.5, 203.0.113.10'), null);
  assert.equal(normalizeIP('fe80::1%eth0'), null);
});

test('repeat traffic rolls up with first and last timestamps, separately by ingress and Eastern day', () => {
  const db = openAudit(':memory:');
  try {
    const ip = '192.168.4.5';
    rollup(db, [connection(ip, now - dayMs), connection(ip), connection(ip, now, 'cloudflare')], now);
    rollup(db, [connection(ip, now + 3000), connection(ip, now + 4000)], now + 5000);
    const rows = db.prepare('SELECT * FROM connections ORDER BY source, day').all();
    assert.equal(rows.length, 3);
    assert.equal(rows[0].source, 'cloudflare');
    assert.equal(rows[1].day, day - 1);
    assert.equal(rows[2].first_seen, now);
    assert.equal(rows[2].last_seen, now + 4000);
    assert.equal(rows[2].requests, 3);
  } finally {
    db.close();
  }
});

test('Eastern day boundaries follow standard and daylight saving time', () => {
  for (const [month, hour] of [[0, 5], [6, 4]]) {
    const midnight = Date.UTC(2026, month, 15, hour);
    assert.equal(auditDay(midnight) - auditDay(midnight - 1), 1);
    assert.equal(auditDay(midnight) - auditDay(midnight + 1), 0);
  }
});

test('retention removes records after 30 Eastern days and enforces the row and page limits', () => {
  const db = openAudit(':memory:');
  try {
    rollup(db, [connection('192.0.2.1', now - 29 * dayMs)], now);
    assert.equal(db.prepare('SELECT count(*) AS n FROM connections').get().n, 1);
    rollup(db, [], now + dayMs);
    assert.equal(db.prepare('SELECT count(*) AS n FROM connections').get().n, 0);
    const entries = Array.from({ length: rowLimit + 20 }, (_, index) =>
      connection('2001:db8::' + (index + 1).toString(16), now + index));
    rollup(db, entries, now);
    assert.equal(db.prepare('SELECT count(*) AS n FROM connections').get().n, rowLimit);
    assert.equal(db.prepare('SELECT min(last_seen) AS oldest FROM connections').get().oldest, now + 20);
    assert.equal(db.prepare('PRAGMA max_page_count').get().max_page_count, 4096);
  } finally {
    db.close();
  }
});
