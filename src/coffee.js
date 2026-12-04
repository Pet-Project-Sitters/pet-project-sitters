const localClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', hourCycle: 'h23',
});

export function weeks(now = new Date()) {
  const { year, month, day, hour } = Object.fromEntries(
    localClock.formatToParts(now).map(({ type, value }) => [type, Number(value)]),
  );
  const monday = new Date(Date.UTC(year, month - 1, day));
  monday.setUTCDate(day - ((monday.getUTCDay() + 6) % 7));
  if (monday.getUTCDate() === day && hour < 10) {
    monday.setUTCDate(monday.getUTCDate() - 7);
  }
  const due = monday.toISOString().slice(0, 10);
  monday.setUTCDate(monday.getUTCDate() + 7);
  return { due, open: monday.toISOString().slice(0, 10) };
}

const pairKey = (a, b) => [a, b].sort().join(':');

export function pairMembers(ids, history, random = Math.random) {
  const pool = [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const lastPair = new Map();
  const lastBye = new Map();
  for (const row of history) {
    if (row.partner_id) {
      lastPair.set(pairKey(row.member_id, row.partner_id), row.round);
    } else {
      lastBye.set(row.member_id, row.round);
    }
  }

  const results = [];
  if (pool.length % 2) {
    const bye = pool.reduce((a, b) => (lastBye.get(b) ?? '') < (lastBye.get(a) ?? '') ? b : a);
    pool.splice(pool.indexOf(bye), 1);
    results.push([bye, null]);
  }

  while (pool.length) {
    const member = pool.shift();
    const previousRound = id => lastPair.get(pairKey(member, id)) ?? '';
    const partner = pool.reduce((a, b) => previousRound(b) < previousRound(a) ? b : a);
    pool.splice(pool.indexOf(partner), 1);
    results.push([member, partner], [partner, member]);
  }
  return results;
}

export const stmt = (db, sql, ...values) => db.prepare(sql).bind(...values);

export async function roster(db, round) {
  return (await stmt(db, 'SELECT member_id FROM enrollment WHERE round = ? ORDER BY member_id', round).all())
    .results.map(row => row.member_id);
}

export async function draw(db, round) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (await stmt(db, 'SELECT id FROM rounds WHERE id = ?', round).first()) return;
    const ids = await roster(db, round);
    const history = (await stmt(db, 'SELECT round, member_id, partner_id FROM results WHERE round < ? ORDER BY round', round).all()).results;
    const drawId = crypto.randomUUID();
    const pairs = pairMembers(ids, history);
    const input = JSON.stringify(pairs);
    const [closed] = await db.batch([
      stmt(db, `INSERT INTO rounds (id, draw_id)
        SELECT ?, ? WHERE ? = (
          SELECT COALESCE(group_concat(member_id), '') FROM (
            SELECT member_id FROM enrollment WHERE round = ? ORDER BY member_id
          )
        ) ON CONFLICT DO NOTHING`, round, drawId, ids.join(','), round),
      stmt(db, `INSERT INTO results (round, member_id, partner_id)
        SELECT rounds.id, json_extract(pair.value, '$[0]'), json_extract(pair.value, '$[1]')
        FROM rounds, json_each(?) AS pair WHERE rounds.id = ? AND rounds.draw_id = ?`, input, round, drawId),
    ]);
    if (closed.meta.changes) return;
  }
  throw new Error('Enrollment changed during the draw');
}
