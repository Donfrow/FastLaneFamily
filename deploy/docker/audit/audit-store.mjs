import { isIP } from 'node:net';
import { DatabaseSync } from 'node:sqlite';

export const databaseFile = '/app/connection-audit/connections.sqlite';
export const easternTimeZone = 'America/New_York';
export const dayMs = 86_400_000;
export const rowLimit = 10_000;
const retentionDays = 30;
const calendar = new Intl.DateTimeFormat('en-US', {
  timeZone: easternTimeZone, year: 'numeric', month: 'numeric', day: 'numeric',
});

export function auditDay(time) {
  const parts = Object.fromEntries(calendar.formatToParts(time).map(({ type, value }) => [type, value]));
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / dayMs;
}

export function normalizeIP(value) {
  if (typeof value !== 'string' || !isIP(value) || value.includes('%')) return null;
  if (isIP(value) === 4) return value;
  const canonical = new URL('http://[' + value + ']/').hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const number = parseInt(mapped[1] + mapped[2].padStart(4, '0'), 16);
  return [24, 16, 8, 0].map(shift => (number >>> shift) & 255).join('.');
}

export function openAudit(file = databaseFile) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 1000;
    PRAGMA journal_mode = DELETE;
    PRAGMA page_size = 4096;
    PRAGMA max_page_count = 4096;
    CREATE TABLE IF NOT EXISTS connections (
      source TEXT NOT NULL, ip TEXT NOT NULL, day INTEGER NOT NULL,
      first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, requests INTEGER NOT NULL,
      country TEXT, region TEXT, city TEXT, hostname TEXT, lookup_at INTEGER,
      PRIMARY KEY (source, ip, day)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS last_seen_idx ON connections (last_seen DESC);
  `);
  return db;
}

export function rollup(db, entries, now = Date.now()) {
  const cutoff = auditDay(now) - retentionDays + 1;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM connections WHERE day < ?').run(cutoff);
    const upsert = db.prepare(`
      INSERT INTO connections
        (source, ip, day, first_seen, last_seen, requests, country, region, city, hostname, lookup_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(source, ip, day) DO UPDATE SET
        first_seen = min(first_seen, excluded.first_seen),
        last_seen = max(last_seen, excluded.last_seen),
        requests = min(2147483647, requests + excluded.requests),
        country = coalesce(excluded.country, country)
    `);
    const previousLookup = db.prepare(`
      SELECT country, region, city, hostname, lookup_at FROM connections
      WHERE source = ? AND ip = ? AND lookup_at >= ?
      ORDER BY day DESC LIMIT 1
    `);
    for (const entry of entries) {
      if (entry.day < cutoff) continue;
      const lookup = previousLookup.get(entry.source, entry.ip, now - 7 * dayMs);
      upsert.run(entry.source, entry.ip, entry.day, entry.first, entry.last, entry.count,
        entry.country ?? lookup?.country ?? null, lookup?.region ?? null, lookup?.city ?? null,
        lookup?.hostname ?? null, lookup?.lookup_at ?? null);
    }
    db.prepare(`
      DELETE FROM connections WHERE (source, ip, day) IN (
        SELECT source, ip, day FROM connections ORDER BY last_seen DESC LIMIT -1 OFFSET ?
      )
    `).run(rowLimit);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
