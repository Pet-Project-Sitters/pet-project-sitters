// The caller verifies Telegram identity and current group membership. The
// server selects the scope. Only an isolated pilot can supply eligibility.
export function installStray(sqlite) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS stray_turns (
      id INTEGER PRIMARY KEY,
      scope TEXT NOT NULL,
      round TEXT NOT NULL,
      member_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('holding', 'declined', 'passed')),
      origin TEXT,
      branch TEXT,
      note TEXT,
      UNIQUE (scope, round, member_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS stray_keeper ON stray_turns(scope, round)
      WHERE status = 'holding';
  `);
}

export class StrayError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function getStray({ db }, user, { due, open, scope = 'weekly', eligible, repoUrl }) {
  const pilot = scope !== 'weekly';
  const id = String(user.id);
  const invited = pilot ? eligible === true : Boolean(db.prepare(`
    SELECT 1 FROM results WHERE member_id = ? AND round = ? AND partner_id IS NULL
  `).get(id, due));

  // A new Monday automatically releases any unfinished turn.
  let status = 'watching';
  if (invited) {
    const own = db.prepare('SELECT status FROM stray_turns WHERE scope = ? AND round = ? AND member_id = ?')
      .get(scope, due, id);
    const busy = db.prepare("SELECT 1 FROM stray_turns WHERE scope = ? AND round = ? AND status = 'holding'")
      .get(scope, due);
    status = own?.status ?? (busy ? 'busy' : 'available');
  }

  const history = db.prepare(`
    SELECT round, origin, branch, note FROM stray_turns
    WHERE scope = ? AND status = 'passed' AND (branch IS NOT NULL OR note IS NOT NULL)
    ORDER BY id DESC
  `).all(scope);
  return { scope, due, open, pilot, eligible: invited, status, history, repoUrl: repoUrl ?? null };
}

function handoff(data, history) {
  const { branch = '', origin = 'main', note = '' } = data;
  if (typeof branch !== 'string' || typeof note !== 'string' || note.length > 200 ||
      /[\p{Cc}\p{Bidi_Control}]/u.test(note)) {
    throw new StrayError(400, 'Use up to 200 characters on one line.');
  }
  const name = branch.trim();
  if (name) {
    // Use a single URL-safe path segment. A fresh idea has no parent.
    if (!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(name)) {
      throw new StrayError(400, 'Use a short branch name like moon-radio.');
    }
    const known = new Set(['main', ...history.map(item => item.branch).filter(Boolean)]);
    if (origin !== null && !known.has(origin)) {
      throw new StrayError(400, 'Choose a previous branch or start fresh.');
    }
    if (known.has(name) && origin !== name) {
      throw new StrayError(400, 'That branch exists. Continue it or choose a new name.');
    }
  }
  return [name ? origin : null, name || null, note.trim() || null];
}

export function updateStray(db, user, context, data) {
  return db.transaction(() => {
    const { due, scope, eligible, status, history } = getStray(db, user, context);
    if (!eligible) throw new StrayError(403, 'Turns are for people without a match this round.');
    if (data?.due !== due || data.scope !== scope) {
      throw new StrayError(409, 'This turn has expired. Refresh The Stray.');
    }
    const key = [scope, due, String(user.id)];
    const { action } = data;
    if (action === 'take' || action === 'decline') {
      if (status !== 'available' && !(action === 'decline' && status === 'busy')) {
        throw new StrayError(409, 'The Stray has moved on. Refresh to see the latest turn.');
      }
      db.db.prepare('INSERT INTO stray_turns (scope, round, member_id, status) VALUES (?, ?, ?, ?)')
        .run(...key, action === 'take' ? 'holding' : 'declined');
    } else if (action === 'pass') {
      if (status !== 'holding') throw new StrayError(409, 'You have no active turn. Refresh The Stray.');
      db.db.prepare(`
        UPDATE stray_turns SET status = 'passed', origin = ?, branch = ?, note = ?
        WHERE scope = ? AND round = ? AND member_id = ?
      `).run(...handoff(data, history), ...key);
    } else {
      throw new StrayError(400, 'Unknown move.');
    }
    return getStray(db, user, context);
  });
}
