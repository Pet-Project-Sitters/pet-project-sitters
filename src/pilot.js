import { draftLink, meetingDetails, meetingNote, pairMembers, publicProfile, weeks } from './coffee.js';
import { getGroupMember } from './telegram.js';

export function installPilot(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS pilots (
      id INTEGER PRIMARY KEY,
      opened_at INTEGER NOT NULL,
      drawn_at INTEGER,
      closed_at INTEGER,
      revision INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_pilot ON pilots ((1)) WHERE closed_at IS NULL;
    CREATE TABLE IF NOT EXISTS testers (
      pilot INTEGER NOT NULL REFERENCES pilots(id),
      member_id TEXT NOT NULL,
      name TEXT NOT NULL,
      username TEXT,
      joined_at INTEGER NOT NULL,
      mode TEXT NOT NULL,
      city TEXT,
      place_id INTEGER,
      excluded INTEGER NOT NULL DEFAULT 0,
      partner_id TEXT,
      meeting TEXT,
      meeting_city TEXT,
      PRIMARY KEY (pilot, member_id)
    );
  `);
}

export class PilotError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(condition, message = 'The roster changed. Refresh and try again.') {
  if (!condition) throw new PilotError(409, message);
}

function latest(db) {
  return db.db.prepare('SELECT * FROM pilots ORDER BY id DESC LIMIT 1').get();
}

function active(db) {
  const pilot = latest(db);
  return pilot?.closed_at == null ? pilot : undefined;
}

export function personalPilot(db, user) {
  const pilot = active(db);
  if (!pilot) return null;
  const entry = db.db.prepare(`
    SELECT t.mode, t.city, t.place_id AS placeId, t.partner_id, t.meeting, t.meeting_city,
           t.excluded, partner.name, partner.username
    FROM testers t LEFT JOIN testers partner ON partner.pilot = t.pilot AND partner.member_id = t.partner_id
    WHERE t.pilot = ? AND t.member_id = ?
  `).get(pilot.id, String(user.id));
  const drawn = pilot.drawn_at != null;
  if (drawn && (!entry || entry.excluded)) return null;
  const result = { id: pilot.id, drawn, enrolled: Boolean(entry) };
  if (entry) {
    result.preferences = { mode: entry.mode, city: entry.city, placeId: entry.placeId };
    if (drawn) {
      const profile = publicProfile(entry);
      result.match = {
        name: entry.name, url: profile ? draftLink(profile, entry.meeting) : null,
        note: meetingNote({ ...entry, city: entry.meeting_city }),
      };
    }
  }
  return result;
}

export function enrollTester(db, user, pilotId, preferences, now) {
  return db.transaction(() => {
    const pilot = active(db);
    check(pilot && pilot.id === pilotId && pilot.drawn_at == null, 'This test is no longer open. Refresh to see the result.');
    const id = String(user.id);
    if (preferences) {
      db.db.prepare(`
        INSERT INTO testers (pilot,member_id,name,username,joined_at,mode,city,place_id)
        VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT (pilot,member_id) DO UPDATE SET
          name=excluded.name, username=excluded.username, joined_at=excluded.joined_at,
          mode=excluded.mode, city=excluded.city, place_id=excluded.place_id
      `).run(pilotId, id, [user.first_name, user.last_name].filter(Boolean).join(' '), user.username ?? null,
        now, preferences.mode, preferences.city ?? null, preferences.placeId ?? null);
    } else {
      db.db.prepare('DELETE FROM testers WHERE pilot = ? AND member_id = ?').run(pilotId, id);
    }
    db.db.prepare('UPDATE pilots SET revision = revision + 1 WHERE id = ?').run(pilotId);
    return personalPilot(db, user);
  });
}

function roster(db, id) {
  return db.db.prepare(`
    SELECT member_id, name, username, joined_at, mode, city, place_id AS placeId,
           excluded, partner_id, meeting, meeting_city
    FROM testers WHERE pilot = ? ORDER BY member_id
  `).all(id);
}

function outcomes(rows) {
  return rows.filter(r => !r.excluded && (!r.partner_id || r.member_id < r.partner_id)).map(row => ({
    member: row.member_id, partner: row.partner_id, note: meetingNote({ ...row, city: row.meeting_city }),
  }));
}

export function dashboard(db, { open, due }) {
  const sql = db.db;
  const people = sql.prepare(`
    WITH profiles AS (
      SELECT id, name, username FROM members
      UNION ALL
      SELECT t.member_id, t.name, t.username FROM testers t
      JOIN (SELECT member_id, max(pilot) AS pilot FROM testers GROUP BY member_id) last USING (member_id, pilot)
      WHERE NOT EXISTS (SELECT 1 FROM members WHERE id=t.member_id)
    )
    SELECT m.id AS member_id, m.name, m.username, e.mode, e.city, e.confirmed_at,
           o.member_id IS NOT NULL AS onboarded,
           (SELECT count(*) FROM results r WHERE r.member_id=m.id) AS rounds
    FROM profiles m LEFT JOIN enrollments e ON m.id=e.member_id AND e.round=?
    LEFT JOIN onboarding o ON o.member_id=m.id
    ORDER BY e.mode IS NULL, e.confirmed_at DESC, m.name COLLATE NOCASE
  `).all(open);
  const recent = sql.prepare('SELECT * FROM rounds ORDER BY id DESC LIMIT 8').all();
  const results = sql.prepare('SELECT member_id, partner_id, meeting, city AS meeting_city FROM results WHERE round=?');
  const pilot = latest(db);
  const current = active(db);
  const testers = current ? roster(db, current.id) : [];
  return {
    open, people,
    relay: sql.prepare(`
      SELECT scope, status, count(*) AS total FROM stray_turns
      WHERE round=? AND scope IN ('weekly', ?) GROUP BY scope, status
    `).all(due, 'pilot:' + current?.id),
    introCount: sql.prepare('SELECT count(*) AS n FROM onboarding').get().n,
    queue: sql.prepare('SELECT count(*) AS pending, count(*) FILTER (WHERE attempts > 0) AS retries, min(available_at) AS next FROM outbox').get(),
    rounds: recent.map(r => ({ ...r, outcomes: outcomes(results.all(r.id)) })),
    lastPilotId: pilot?.id ?? 0,
    pilot: current ? { ...current, testers, outcomes: current.drawn_at == null ? [] : outcomes(testers) } : null,
    previous: sql.prepare(`
      SELECT p.id, p.drawn_at, p.closed_at, count(t.member_id) AS signups,
             count(t.partner_id)/2 AS pairs, count(*) FILTER (WHERE t.excluded = 1) AS excluded
      FROM pilots p LEFT JOIN testers t ON t.pilot=p.id
      WHERE p.closed_at IS NOT NULL GROUP BY p.id ORDER BY p.id DESC LIMIT 8
    `).all(),
  };
}

function weeklyRoster(db, open) {
  return db.db.prepare(`
    SELECT member_id, mode, city, place_id AS placeId, confirmed_at FROM enrollments
    WHERE round=? ORDER BY member_id
  `).all(open);
}

// Check the same Telegram group as the scheduler. No SQLite transaction spans a network request.
export async function administer({ db, telegram, groupId, signal, now, owner }, data) {
  const { open } = weeks(new Date(now()));
  const pilot = active(db);
  const preview = data.action === 'preview';
  if (preview) {
    check(data.round === open);
  } else if (data.action === 'open') {
    return db.transaction(() => {
      check(!active(db) && (latest(db)?.id ?? 0) === data.lastPilotId);
      db.db.prepare('INSERT INTO pilots (opened_at) VALUES (?)').run(now());
    });
  } else {
    check(pilot && pilot.id === data.id && pilot.revision === data.revision);
    if (data.action === 'close') {
      check(db.db.prepare(`
        UPDATE pilots SET closed_at = ? WHERE id = ? AND revision = ? AND closed_at IS NULL
      `).run(now(), pilot.id, pilot.revision).changes);
      return;
    }
    check(data.action === 'draw' && pilot.drawn_at == null);
  }

  const rows = preview ? weeklyRoster(db, open) : roster(db, pilot.id);
  check(rows.length, 'Nobody has signed up yet.');
  const eligible = new Map();
  const excluded = [];
  for (const row of rows) {
    const member = await getGroupMember(telegram, groupId, row.member_id, signal);
    if (!member) {
      excluded.push(row.member_id);
      continue;
    }
    const profile = member.user;
    if (!preview && String(profile?.id) === row.member_id) {
      row.name = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
      row.username = profile.username ?? null;
    }
    eligible.set(row.member_id, row);
  }
  if ((await getGroupMember(telegram, groupId, owner, signal))?.status !== 'creator') {
    throw new PilotError(403, 'Only the group owner can run a draw.');
  }
  signal?.throwIfAborted();
  const history = preview ? db.db.prepare(
    'SELECT round, member_id, partner_id FROM results WHERE round < ? ORDER BY round'
  ).all(open) : [];
  const matches = pairMembers([...eligible.keys()], history, Math.random, eligible).map(([id, partner]) => {
    const { meeting, city } = meetingDetails(eligible.get(id), eligible.get(partner));
    return { member_id: id, partner_id: partner, meeting, meeting_city: city };
  });
  if (preview) {
    check(open === weeks(new Date(now())).open && JSON.stringify(rows) === JSON.stringify(weeklyRoster(db, open)));
    return { outcomes: outcomes(matches), excluded };
  }
  db.transaction(() => {
    const fresh = active(db);
    check(fresh?.id === pilot.id && fresh.drawn_at == null && fresh.revision === pilot.revision);
    const save = db.db.prepare(`
      UPDATE testers SET partner_id=?, meeting=?, meeting_city=?, name=?, username=? WHERE pilot=? AND member_id=?
    `);
    for (const row of matches) {
      const { name, username } = eligible.get(row.member_id);
      save.run(row.partner_id, row.meeting, row.meeting_city, name, username, pilot.id, row.member_id);
    }
    const skip = db.db.prepare('UPDATE testers SET excluded=1 WHERE pilot=? AND member_id=?');
    for (const id of excluded) skip.run(pilot.id, id);
    db.db.prepare('UPDATE pilots SET drawn_at=?, revision=revision+1 WHERE id=?').run(now(), pilot.id);
  });
}
