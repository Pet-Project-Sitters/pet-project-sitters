import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { matchMessage, meetingDetails, pairMembers, startingRoles, weeks } from './coffee.js';

const UPDATE_WINDOW = 2 * 24 * 60 * 60 * 1000;

const schema = `
  CREATE TABLE members (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    username TEXT
  );

  CREATE TABLE enrollments (
    round TEXT NOT NULL,
    member_id TEXT NOT NULL REFERENCES members(id),
    PRIMARY KEY (round, member_id)
  );
  CREATE INDEX enrollments_member ON enrollments(member_id);

  CREATE TABLE rounds (
    id TEXT PRIMARY KEY NOT NULL,
    drawn_at INTEGER NOT NULL
  );

  CREATE TABLE results (
    round TEXT NOT NULL REFERENCES rounds(id),
    member_id TEXT NOT NULL REFERENCES members(id),
    partner_id TEXT REFERENCES members(id),
    PRIMARY KEY (round, member_id)
  );
  CREATE INDEX results_member ON results(member_id, round);

  CREATE TABLE processed_updates (
    id INTEGER PRIMARY KEY,
    processed_at INTEGER NOT NULL
  );
  CREATE INDEX processed_updates_age ON processed_updates(processed_at);

  CREATE TABLE outbox (
    id INTEGER PRIMARY KEY,
    payload TEXT NOT NULL,
    available_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX outbox_ready ON outbox(available_at, id);
`;

export class CoffeeDatabase {
  constructor(filename) {
    if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
    this.db = new DatabaseSync(filename, { timeout: 5000 });
    try {
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
      this.transaction(() => {
        const { user_version } = this.db.prepare('PRAGMA user_version').get();
        if (user_version > 6) throw new Error('Unsupported SQLite schema version');
        if (user_version === 0) this.db.exec(schema);
        if (user_version < 2) this.db.exec(`
          ALTER TABLE enrollments ADD COLUMN mode TEXT NOT NULL DEFAULT 'online'
            CHECK (mode IN ('online', 'open', 'in_person'));
          ALTER TABLE enrollments ADD COLUMN city TEXT;
          ALTER TABLE results ADD COLUMN meeting TEXT;
          ALTER TABLE results ADD COLUMN city TEXT;
        `);
        if (user_version < 3) this.db.exec(`
          ALTER TABLE enrollments ADD COLUMN place_id INTEGER;
        `);
        if (user_version < 4) this.db.exec(`
          CREATE TABLE onboarding (member_id TEXT PRIMARY KEY NOT NULL);
          INSERT INTO onboarding (member_id)
            SELECT member_id FROM enrollments UNION SELECT member_id FROM results;
        `);
        if (user_version < 5) this.db.exec(`
          ALTER TABLE enrollments ADD COLUMN confirmed_at INTEGER NOT NULL DEFAULT 0;
        `);
        if (user_version < 6) this.db.exec(`
          ALTER TABLE results ADD COLUMN starting_role TEXT CHECK (starting_role IN ('host', 'sitter'));
          PRAGMA user_version = 6;
        `);
      });
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  close() {
    this.db.close();
  }

  transaction(action) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  hasProcessed(id, now) {
    return Boolean(this.db.prepare('SELECT 1 FROM processed_updates WHERE id = ? AND processed_at > ?')
      .get(id, now - UPDATE_WINDOW));
  }

  applyUpdate(id, now, action) {
    return this.transaction(() => {
      const recorded = this.db.prepare(`
        INSERT INTO processed_updates (id, processed_at) VALUES (?, ?)
        ON CONFLICT(id) DO UPDATE SET processed_at = excluded.processed_at
        WHERE processed_updates.processed_at <= ?
      `).run(id, now, now - UPDATE_WINDOW);
      if (recorded.changes) action();
    });
  }

  pruneUpdates(now) {
    this.db.prepare('DELETE FROM processed_updates WHERE processed_at <= ?').run(now - UPDATE_WINDOW);
  }

  hasSeenIntro(id) {
    return Boolean(this.db.prepare('SELECT 1 FROM onboarding WHERE member_id = ?').get(id));
  }

  completeIntro(id) {
    this.db.prepare('INSERT INTO onboarding (member_id) VALUES (?) ON CONFLICT DO NOTHING').run(id);
  }

  saveMember(user) {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
    this.db.prepare(`
      INSERT INTO members (id, name, username) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, username = excluded.username
    `).run(String(user.id), name, user.username ?? null);
  }

  enroll(id, round, preferences, confirmedAt = 0) {
    return Boolean(this.db.prepare(`
      INSERT INTO enrollments (round, member_id, mode, city, place_id, confirmed_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM rounds WHERE id = ?)
      ON CONFLICT (round, member_id) DO UPDATE SET
        mode = excluded.mode, city = excluded.city, place_id = excluded.place_id,
        confirmed_at = excluded.confirmed_at
      WHERE ?
    `).run(round, id, preferences?.mode ?? 'online', preferences?.city ?? null, preferences?.placeId ?? null,
      confirmedAt, round, Number(Boolean(preferences))).changes);
  }

  // The HTTP server and poller share one instance. Pending checks cannot
  // survive a restart, so only committed confirmations need a persisted time.
  #pending = new Map();

  beginSignup(id, round, startedAt) {
    const attempt = { id, round, startedAt };
    this.#pending.set(id, attempt);
    return attempt;
  }

  isCurrentSignup(attempt) {
    return this.#pending.get(attempt.id) === attempt;
  }

  finishSignup(attempt) {
    if (!this.isCurrentSignup(attempt)) return false;
    return this.#pending.delete(attempt.id);
  }

  // Telegram dates have second precision. Honor withdrawals in a tie.
  cancel(id, round, eventTime = null) {
    const pending = this.#pending.get(id);
    const interrupted = pending?.round === round && (eventTime == null || pending.startedAt <= eventTime)
      && this.finishSignup(pending);
    const removed = this.db.prepare(`
      DELETE FROM enrollments WHERE round = ? AND member_id = ?
        AND (? IS NULL OR confirmed_at <= ?)
        AND NOT EXISTS (SELECT 1 FROM rounds WHERE id = ?)
    `).run(round, id, eventTime, eventTime, round).changes;
    return Boolean(removed || interrupted);
  }

  removeOpenEnrollments(id, through = null, eventTime = null) {
    const pending = this.#pending.get(id);
    if (pending && (!through || pending.round <= through) && (eventTime == null || pending.startedAt <= eventTime)) {
      this.finishSignup(pending);
    }
    this.db.prepare(`
      DELETE FROM enrollments WHERE member_id = ? AND (? IS NULL OR round <= ?)
        AND (? IS NULL OR confirmed_at <= ?)
        AND NOT EXISTS (SELECT 1 FROM rounds WHERE rounds.id = enrollments.round)
    `).run(id, through, through, eventTime, eventTime);
  }

  status(id, round) {
    const preferences = this.db.prepare('SELECT mode, city, place_id AS placeId FROM enrollments WHERE member_id = ? AND round = ?').get(id, round);
    const latest = this.db.prepare(`
      SELECT results.round, results.partner_id, results.meeting, results.city,
        results.starting_role AS role, partner.name, partner.username
      FROM results LEFT JOIN members AS partner ON partner.id = results.partner_id
      WHERE results.member_id = ? ORDER BY results.round DESC LIMIT 1
    `).get(id);
    return { enrolled: Boolean(preferences), preferences, latest };
  }

  enqueue(chatId, payload, now) {
    this.db.prepare('INSERT INTO outbox (payload, available_at) VALUES (?, ?)')
      .run(JSON.stringify({ chat_id: Number(chatId), ...payload }), now);
  }

  nextMessage(now) {
    const item = this.db.prepare(`
      SELECT id, payload, attempts FROM outbox WHERE available_at <= ? ORDER BY available_at, id LIMIT 1
    `).get(now);
    return item && { ...item, payload: JSON.parse(item.payload) };
  }

  clearMessage(id) {
    this.db.prepare('DELETE FROM outbox WHERE id = ?').run(id);
  }

  retryMessage(id, nextAttempt) {
    this.db.prepare('UPDATE outbox SET attempts = attempts + 1, available_at = ? WHERE id = ?')
      .run(nextAttempt, id);
  }

  isDrawn(round) {
    return Boolean(this.db.prepare('SELECT 1 FROM rounds WHERE id = ?').get(round));
  }

  dueMembers(due) {
    return this.db.prepare(`
      SELECT DISTINCT member_id FROM enrollments
      WHERE round <= ? AND NOT EXISTS (SELECT 1 FROM rounds WHERE rounds.id = enrollments.round)
    `).all(due).map(row => row.member_id);
  }

  drawDueRounds(due, now, { random = Math.random, miniAppUrl } = {}) {
    const { open } = weeks(new Date(now));
    const signup = this.db.prepare('SELECT 1 FROM enrollments WHERE round = ? AND member_id = ?');
    const rounds = this.db.prepare(`
      SELECT DISTINCT enrollments.round FROM enrollments
      LEFT JOIN rounds ON rounds.id = enrollments.round
      WHERE enrollments.round <= ? AND rounds.id IS NULL
      ORDER BY enrollments.round
    `).all(due);

    for (const { round } of rounds) {
      this.transaction(() => {
        const closed = this.db.prepare('INSERT INTO rounds VALUES (?, ?) ON CONFLICT DO NOTHING').run(round, now);
        if (!closed.changes) return;

        const enrollments = this.db.prepare('SELECT member_id, mode, city, place_id AS placeId FROM enrollments WHERE round = ? ORDER BY member_id')
          .all(round);
        const preferences = new Map(enrollments.map(entry => [entry.member_id, entry]));
        const history = this.db.prepare('SELECT round, member_id, partner_id FROM results WHERE round < ? ORDER BY round')
          .all(round);
        const save = this.db.prepare(`
          INSERT INTO results (round, member_id, partner_id, meeting, city, starting_role)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        const profile = this.db.prepare('SELECT name, username FROM members WHERE id = ?');
        const pairs = pairMembers([...preferences.keys()], history, random, preferences);
        const roles = startingRoles(pairs, random);
        for (const [member, partner] of pairs) {
          const role = roles.get(member) ?? null;
          const details = meetingDetails(preferences.get(member), preferences.get(partner));
          save.run(round, member, partner, details.meeting, details.city, role);
          const contact = partner === null ? {} : profile.get(partner);
          const enrolled = partner === null && Boolean(signup.get(open, member));
          const result = { round, partner_id: partner, role, ...details, ...contact };
          this.enqueue(member, matchMessage(result, { miniAppUrl, enrolled }), now);
        }
      });
    }
  }
}
