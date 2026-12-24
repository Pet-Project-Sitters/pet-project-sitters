const dates = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
const date = value => dates.format(new Date(value));
const modes = { online: 'Online', open: 'Both', in_person: 'In person' };

function el(tag, label, style) {
  const node = document.createElement(tag);
  if (label != null) node.textContent = label;
  if (style) node.className = style;
  return node;
}

function section(title, open = false) {
  const details = el('details');
  details.open = open;
  details.append(el('summary', title));
  return details;
}

function row(title, detail) {
  const item = el('div', null, 'pilot-row');
  item.append(el('strong', title), el('small', detail));
  return item;
}

function people(list, test = false) {
  const result = document.createDocumentFragment();
  for (const person of list) {
    const identity = person.name + (person.username ? ' · @' + person.username : '');
    const time = person.joined_at || person.confirmed_at * 1000;
    const info = [person.excluded ? 'Left group' : null, modes[person.mode] ?? 'No signup', person.city,
      time ? date(time) : null, !test && person.onboarded ? 'Intro complete' : null,
      test ? null : 'Draws ' + person.rounds, 'ID ' + person.member_id];
    result.append(row(identity, info.filter(Boolean).join(' · ')));
  }
  return result;
}

function results(list, outcomes, excluded = []) {
  const names = new Map(list.map(p => [p.member_id, p.name + (p.username ? ' @' + p.username : ' #' + p.member_id)]));
  const result = el('div', null, 'pilot-results');
  for (const { member, partner, note } of outcomes) {
    const title = names.get(member) + (partner ? ' × ' + names.get(partner) : ' · No match');
    result.append(row(title, note ?? 'No partner left in the online pool.'));
  }
  for (const id of excluded) result.append(row(names.get(id), 'Skipped · no longer in the group'));
  return result;
}

export function setupAdmin(request, onBack) {
  const root = document.querySelector('#admin');
  const content = document.querySelector('#admin-content');
  const status = document.querySelector('#admin-status');
  const refresh = document.querySelector('#refresh-admin');
  const launch = document.querySelector('#open-admin');
  let busy = false;

  function button(label, data, primary = false) {
    const node = el('button', label, primary ? 'primary' : 'text-action');
    node.type = 'button';
    node.onclick = () => {
      if (!data.confirmed && ['close', 'draw'].includes(data.action)) {
        const warning = data.action === 'close' ? 'End this test and hide its results for everyone?' :
          'Draw once and show each tester their result in the app? No messages will be sent.';
        const confirm = el('div', null, 'pilot-confirm');
        const cancel = el('button', 'Go back');
        cancel.onclick = () => { confirm.replaceWith(node); node.focus(); };
        confirm.append(el('p', warning), button(data.action === 'close' ? 'End test' : 'Confirm draw',
          { ...data, confirmed: true }, true), cancel);
        node.replaceWith(confirm);
        cancel.focus({ preventScroll: true });
        return;
      }
      load(data);
    };
    return node;
  }

  function render(data) {
    const { pilot, people: all, preview, queue } = data;
    const enrolled = all.filter(p => p.mode);
    const stats = el('div', null, 'pilot-counts');
    for (const [label, value] of [['Profiles', all.length], ['Weekly', enrolled.length], ['Test', pilot?.testers.length ?? 0]]) {
      const field = el('div');
      field.append(el('strong', value), el('small', label));
      stats.append(field);
    }
    const test = el('section', null, 'pilot-block');
    test.append(el('h2', pilot ? 'Test #' + pilot.id : 'Test draw'));
    if (!pilot) {
      test.append(el('p', 'Invite group members to a separate round. Only volunteers see their results in the app.'),
        button('Open test signups', { action: 'open', lastPilotId: data.lastPilotId }, true));
    } else {
      const { id, revision, testers } = pilot;
      const drawn = pilot.drawn_at != null;
      test.append(el('p', (drawn ? 'Drawn ' + date(pilot.drawn_at) : 'Open since ' + date(pilot.opened_at)) +
        ' · ' + testers.length + ' signed up'));
      if (drawn) {
        test.append(results(testers, pilot.outcomes, testers.filter(p => p.excluded).map(p => p.member_id)),
          el('p', 'Testers can refresh the app to see their match. No messages sent.'));
      } else {
        test.append(el('p', 'Ask friends to open the Mini App and tap “Test round”. Refresh here to check signups.'));
        const run = button('Draw test pairs now', { action: 'draw', id, revision }, true);
        run.disabled = !testers.length;
        test.append(run);
      }
      if (testers.length) {
        const roster = section('Test signups · ' + testers.length, !drawn);
        roster.append(people(testers, true));
        test.append(roster);
      }
      test.append(button('Close test', { action: 'close', id, revision }));
    }
    const weekly = el('section', null, 'pilot-block');
    weekly.append(el('h2', 'Monday · ' + data.open), el('p', Object.entries(modes).map(([mode, label]) =>
      label + ' ' + enrolled.filter(p => p.mode === mode).length).join('  ·  ')));
    const previewButton = button('Preview weekly draw', { action: 'preview', round: data.open });
    previewButton.disabled = !enrolled.length;
    weekly.append(previewButton, el('p', 'Preview only. Nothing is saved or sent. Monday’s results may differ.'));
    if (preview) weekly.append(results(all, preview.outcomes, preview.excluded));
    const roster = section('Weekly signups · ' + enrolled.length);
    roster.append(people(enrolled));
    const directory = section('Known profiles · ' + all.length);
    directory.append(el('p', 'Unique bot and test profiles, including inactive users. The group can have more members.'),
      people(all));
    weekly.append(roster, directory);
    const log = el('section', null, 'pilot-block');
    log.append(el('h2', 'Activity'), el('p', 'Intro completed · ' + data.introCount + ' accounts'),
      row('Message queue · ' + queue.pending, queue.retries + ' awaiting retry' +
        (queue.next ? ' · Next attempt ' + date(queue.next) : '') + ' · Delivery receipts unavailable'));
    for (const stat of data.relay) {
      log.append(row('The Stray · ' + (stat.scope === 'weekly' ? 'Weekly' : 'Test'), stat.total + ' ' + stat.status));
    }
    for (const round of data.rounds) {
      const past = section('Weekly · ' + round.id);
      past.append(el('p', 'Drawn ' + date(round.drawn_at)), results(all, round.outcomes));
      log.append(past);
    }
    for (const past of data.previous) {
      log.append(row('Test #' + past.id + ' · Closed ' + date(past.closed_at),
        past.signups + ' signed up · ' + (past.drawn_at ? past.pairs + ' pairs · ' +
        (past.signups - past.excluded - 2 * past.pairs) + ' unmatched · ' + past.excluded + ' excluded' : 'No draw')));
    }
    content.replaceChildren(stats, test, weekly, log);
  }

  async function load(data) {
    if (busy) return;
    busy = true;
    refresh.disabled = content.inert = true;
    status.textContent = data ? 'Checking the roster…' : 'Refreshing…';
    status.removeAttribute('data-error');
    try {
      const result = await request('/api/admin', data ? 'POST' : 'GET', data);
      render(result);
      status.textContent = 'Updated ' + date(result.updatedAt) + ' · Lisbon time';
      if (result.preview) content.querySelector('.pilot-block:nth-of-type(2) .pilot-results')?.scrollIntoView({ block: 'nearest' });
    } catch (error) {
      content.replaceChildren();
      status.textContent = error.message;
      status.setAttribute('data-error', '');
    } finally {
      busy = false;
      refresh.disabled = content.inert = false;
    }
  }

  launch.onclick = () => {
    root.hidden = false;
    document.querySelector('#admin-title').focus();
    window.scrollTo(0, 0);
    load();
  };
  refresh.onclick = () => load();
  document.querySelector('#exit-admin').onclick = () => {
    if (busy) return;
    root.hidden = true;
    content.replaceChildren();
    onBack();
    launch.focus();
  };
}
