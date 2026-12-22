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
  if (result.meeting === 'required') return 'Meet in person in ' + result.city + '.';
  if (result.meeting === 'possible') return 'You can meet in person in ' + result.city + '.';
  if (result.meeting === 'unavailable') return 'No compatible in-person match was available in your city.';
  return null;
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

// Assign roles after pairing so location and match history never decide who hosts.
export function startingRoles(pairs, random) {
  const roles = new Map();
  for (const [member, partner] of pairs) {
    if (partner === null || roles.has(member)) continue;
    const hostFirst = random() < 0.5;
    roles.set(member, hostFirst ? 'host' : 'sitter');
    roles.set(partner, hostFirst ? 'sitter' : 'host');
  }
  return roles;
}

export function introduction(role) {
  if (role === 'host') return {
    instruction: 'You’re the host. Write first. Share a demo or repo and one thing to try. Switch roles midweek.',
    opener: 'Hey! We matched on Pet Project Sitters. Can I show you my project? I’ve got one thing I’d love your take on.',
  };
  if (role === 'sitter') return {
    instruction: 'You’re the sitter. Your host writes first. Try their project and share feedback. Switch roles midweek.',
    opener: 'Hey! I’m your project sitter. What’s one thing you’d like me to try? A demo or repo works.',
  };
  // Past matches have no assigned roles.
  return {
    instruction: 'Swap a repo or a demo. Pick one thing to try, share what you learned, then switch roles.',
    opener: 'Hey! We matched on Pet Project Sitters. Want to swap demos? What’s one thing you’d like me to try?',
  };
}

export function draftLink(profile, opener) {
  return profile + '?text=' + encodeURIComponent(opener);
}

export function publicProfile(result) {
  return /^[a-zA-Z0-9_]+$/.test(result.username ?? '')
    ? 'https://t.me/' + result.username
    : null;
}

export function matchMessage(result, { miniAppUrl, enrolled = false } = {}) {
  const title = 'Pet Project Sitters · ' + roundDate(result.round);
  const note = meetingNote(result);
  if (!result.partner_id) {
    const text = title + '\n' + (note ?? 'No match this round.');
    if (enrolled) return { text };
    if (!miniAppUrl) return { text: text + ' Use /join to sign up online for the next round.' };
    return {
      text: text + ' Choose your meeting formats to try again next round.',
      reply_markup: { inline_keyboard: [[{ text: 'Choose formats', web_app: { url: miniAppUrl } }]] },
    };
  }
  const profile = publicProfile(result);
  const { instruction, opener } = introduction(result.role);
  const buttons = profile
    ? [{ text: 'Draft a hello', url: draftLink(profile, opener) }, { text: 'Open chat', url: profile }]
    : [{ text: 'View profile', url: 'tg://user?id=' + result.partner_id }];
  return {
    text: [
      title,
      'Meet ' + result.name + '!',
      note ?? 'Meet online.',
      instruction,
      profile ? null : 'Try saying “' + opener + '”',
    ].filter(Boolean).join('\n\n'),
    reply_markup: { inline_keyboard: [buttons] },
  };
}
