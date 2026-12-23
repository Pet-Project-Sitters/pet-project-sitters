export const DRAW_TIME = 'Monday at 10:00 (Europe/Lisbon)';
const displayDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

export function roundDate(round) {
  return displayDate.format(new Date(round));
}

const localClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', hourCycle: 'h23',
});

export function weeks(now = new Date()) {
  const { year, month, day, hour } = Object.fromEntries(
    localClock.formatToParts(now).map(({ type, value }) => [type, Number(value)]),
  );
  const monday = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(day - daysSinceMonday);
  if (daysSinceMonday === 0 && hour < 10) {
    monday.setUTCDate(monday.getUTCDate() - 7);
  }
  const due = monday.toISOString().slice(0, 10);
  monday.setUTCDate(monday.getUTCDate() + 7);
  return { due, open: monday.toISOString().slice(0, 10) };
}

const pairKey = (a, b) => [a, b].sort().join(':');

function sharedCity(a, b) {
  if (!a?.city || !b?.city || a.mode === 'online' || b.mode === 'online') return null;
  if (a.placeId != null || b.placeId != null) return a.placeId === b.placeId ? a.city : null;
  // Existing free-text enrollments remain eligible under their original same-city rule.
  return a.city.toLowerCase() === b.city.toLowerCase() ? a.city : null;
}

export function meetingDetails(a, b) {
  if (!b) return { meeting: a?.mode === 'in_person' ? 'unavailable' : null, city: null };
  const city = sharedCity(a, b);
  return { meeting: city ? (a.mode === 'in_person' || b.mode === 'in_person' ? 'required' : 'possible') : null, city };
}

export function meetingNote(result) {
  if (result.meeting === 'required') return 'In person · ' + result.city;
  if (result.meeting === 'possible') return 'Online or in person · ' + result.city;
  if (result.meeting === 'unavailable') return 'No compatible in-person match was available in your city.';
  return result.partner_id ? 'Online' : null;
}

export function pairMembers(ids, history, random = Math.random, preferences = new Map()) {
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
  const required = id => preferences.get(id)?.mode === 'in_person';
  const city = (a, b) => sharedCity(preferences.get(a), preferences.get(b));
  const remove = id => pool.splice(pool.indexOf(id), 1);
  function choose(member, candidates) {
    const previous = id => lastPair.get(pairKey(member, id)) ?? '';
    return candidates.reduce((pick, id) => {
      if (previous(id) < previous(pick)) return id;
      if (previous(id) === previous(pick) && city(member, id) && !city(member, pick)) return id;
      return pick;
    });
  }

  const inPerson = pool.filter(required)
    .sort((a, b) => (lastBye.get(b) ?? '').localeCompare(lastBye.get(a) ?? ''));
  for (const member of inPerson) {
    if (!pool.includes(member)) continue;
    remove(member);
    const candidates = pool.filter(id => city(member, id));
    if (!candidates.length) {
      results.push([member, null]);
      continue;
    }
    const otherRequired = candidates.filter(required);
    // Leave a willing local partner for the last required attendee if needed.
    const openCount = candidates.length - otherRequired.length;
    const reserveOpen = otherRequired.length % 2 === 1 && openCount === 1;
    const partner = choose(member, reserveOpen ? otherRequired : candidates);
    remove(partner);
    results.push([member, partner], [partner, member]);
  }

  if (pool.length % 2) {
    const bye = pool.reduce((a, b) => (lastBye.get(b) ?? '') < (lastBye.get(a) ?? '') ? b : a);
    remove(bye);
    results.push([bye, null]);
  }

  while (pool.length) {
    const member = pool.shift();
    const partner = choose(member, pool);
    remove(partner);
    results.push([member, partner], [partner, member]);
  }
  return results;
}

export function opener(meeting) {
  const format = meeting === 'required' ? 'coffee' : meeting === 'possible' ? 'coffee or a call' : 'a call';
  return 'Hey! We matched on Pet Project Sitters. When are you free for ' + format + ' this week?';
}

export function draftLink(profile, meeting) {
  return profile + '?text=' + encodeURIComponent(opener(meeting));
}

export function publicProfile(result) {
  return /^[a-zA-Z0-9_]+$/.test(result.username ?? '')
    ? 'https://t.me/' + result.username
    : null;
}

// These line breaks also set the type in the bundled Telegram illustration.
export const EXCHANGE = [
  ['Make plans', 'Set a time for', 'coffee or a call.'],
  ['Meet', 'Swap projects and', 'pick a change to try.'],
  ['Before you go', 'Book a wrap-up', 'for a week later.'],
];

export function matchMessage(result, { miniAppUrl, enrolled = false } = {}) {
  const title = 'Pet Project Sitters · ' + roundDate(result.round);
  const note = meetingNote(result);
  if (!result.partner_id) {
    const text = title + '\n' + (note ?? 'No match this round.');
    if (enrolled) return { text: miniAppUrl ? text + ' Find The Stray in the app if you fancy a side project.' : text };
    if (!miniAppUrl) return { text: text + ' Use /join to sign up online for the next round.' };
    return {
      text: text + ' Take a turn on The Stray, our shared side project, or choose formats to try again next round.',
      reply_markup: { inline_keyboard: [[{ text: 'The Stray & next round', web_app: { url: miniAppUrl } }]] },
    };
  }
  const profile = publicProfile(result);
  const contact = profile
    ? { text: 'Say hello', url: draftLink(profile, result.meeting) }
    : { text: 'View profile', url: 'tg://user?id=' + result.partner_id };
  const heading = 'You matched with ' + result.name + '!';
  const details = heading + '\n' + note + ' · ' + roundDate(result.round);
  const footer = 'No project needed. A chat is enough.' + (profile ? '' : '\n\nTry saying “' + opener(result.meeting) + '”');
  const flow = EXCHANGE.map(([label, ...lines]) => label + ' — ' + lines.join(' ')).join('\n');
  return {
    caption: details + '\n\n' + footer,
    text: details + '\n\n' + flow + '\n\n' + footer,
    // Telegram offsets and JS string lengths both use UTF-16 code units.
    entities: [{ type: 'bold', offset: 0, length: heading.length }],
    reply_markup: { inline_keyboard: [[contact]] },
  };
}
