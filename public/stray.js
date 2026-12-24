function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function cat(changes) {
  const frame = element('div', '', 'stray-cat');
  frame.setAttribute('aria-hidden', 'true');
  frame.innerHTML = `<svg viewBox="0 0 32 30" fill="currentColor">
    <path d="M4 8h3v2h3v2h2v1h8v-1h2v-2h3V8h3v11h2v7h-3v2h-4v2H9v-2H5v-2H2v-7h2z"/>
    <path fill="var(--tint)" d="M9 17h3v4H9zM20 17h3v4h-3zM14 24h4v2h-4z"/>
    <g data-turn="1">
      <path fill="#8448ff" d="M4 16h10v1h4v-1h10v2h-2v4h-1v1h-6v-1h-1v-3h-4v3h-1v1H7v-1H6v-4H4z"/>
      <path fill="white" d="M8 18h2v1H8zM20 18h2v1h-2z"/>
    </g>
    <path data-turn="2" fill="#fa8159" d="M11 5h10v5h3v3H8v-3h3z"/>
    <path data-turn="3" fill="var(--accent)" d="M1 0h2v2h2v2H3v2H1V4H0V2h1zM28 0h2v2h2v2h-2v2h-2V4h-2V2h2z"/>
  </svg>`;
  for (const detail of frame.querySelectorAll('[data-turn]')) {
    if (changes < Number(detail.dataset.turn)) detail.remove();
  }
  return frame;
}

export function branchUrl(repoUrl, branch) {
  if (branch === 'main') return repoUrl + '/tree/main';
  // Fork branches need not exist in the upstream repository.
  return repoUrl + '/pulls?q=' + encodeURIComponent('is:pr head:' + branch);
}

function link(text, repoUrl, branch) {
  if (!repoUrl) return element('strong', text);
  const anchor = element('a', text + ' ↗');
  anchor.href = branch ? branchUrl(repoUrl, branch) : repoUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function showTrail(root, history, repoUrl) {
  if (!history.length) return;
  const trail = element('details');
  trail.append(element('summary', 'Handoffs'));
  for (const { branch, origin, note, round } of history) {
    const entry = element('div', '', 'stray-entry');
    entry.append(element('small', 'Week of ' + round));
    if (branch) {
      const start = origin === branch ? 'Continued ' : (origin ?? 'New idea') + ' → ';
      const path = element('p', start);
      path.append(link(branch, repoUrl, branch));
      entry.append(path);
    }
    if (note) entry.append(element('p', note));
    trail.append(entry);
  }
  root.append(trail);
}

function showTurn(root, history, button, send) {
  const form = element('form');
  const label = element('label', 'Start from');
  const base = element('select');
  const branches = new Set([...history.map(item => item.branch).filter(Boolean), 'main']);
  for (const branch of branches) base.add(new Option(branch, branch));
  base.add(new Option('A completely new idea', ''));
  label.append(base);
  const branchLabel = element('label', 'Branch to share · optional');
  const name = element('input');
  name.placeholder = 'moon-radio';
  name.maxLength = 48;
  name.autocapitalize = 'none';
  name.spellcheck = false;
  name.value = base.value;
  base.onchange = () => { name.value = base.value; };
  branchLabel.append(name);
  const noteLabel = element('label', 'Group note · optional');
  const note = element('input');
  note.maxLength = 200;
  note.placeholder = 'The mute button now plays jazz.';
  noteLabel.append(note);
  const submit = element('button', 'Pass it on', 'primary');
  form.append(label, branchLabel, noteLabel, element('small', 'The group sees your branch and note. Leave out personal details.'), submit);
  form.onsubmit = event => {
    event.preventDefault();
    send({ action: 'pass', origin: base.value || null, branch: name.value, note: note.value });
  };
  root.append(form, button('Pass without changes', () => send({ action: 'pass' })));
}

export function clearStray(root) {
  root.hidden = true;
  root.replaceChildren();
}

export function mountStray(root, request, state) {
  // A refresh can cross the weekly cutoff while the Mini App is still open.
  if (!state.eligible) return clearStray(root);
  const { history, pilot, status, due, scope } = state;
  const repo = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[\w-][\w.-]*$/.test(state.repoUrl) ? state.repoUrl : null;
  const path = pilot ? '/api/stray?pilot=1' : '/api/stray';
  const panel = element('div', '', 'stray-panel');
  const alert = element('p', '', 'stray-error');
  alert.setAttribute('role', 'alert');

  function button(text, click, className) {
    const node = element('button', text, className);
    node.type = 'button';
    node.onclick = click;
    return node;
  }

  async function send(data) {
    alert.textContent = '';
    for (const node of panel.querySelectorAll('button, input, select')) node.disabled = true;
    try {
      const next = await (data ? request(path, 'POST', { due, scope, ...data }) : request(path));
      if (panel.parentNode !== root) return;
      mountStray(root, request, next);
      root.querySelector('h2')?.focus({ preventScroll: true });
    } catch (error) {
      alert.textContent = error.message;
      for (const node of panel.querySelectorAll('button, input, select')) node.disabled = false;
    }
  }

  const heading = element('h2', pilot ? 'The Stray · Test' : 'The Stray');
  heading.tabIndex = -1;
  const title = element('div', '', 'stray-title');
  title.append(cat(history.length), heading, button('Refresh', () => send()));
  panel.append(title);

  const copy = {
    available: 'Fancy a turn? Take our shared project anywhere. Build on a branch or start something wildly unrelated.',
    busy: 'Someone has The Stray. Check back when they pass it on.',
    holding: pilot ? 'Your turn. Make up a branch and pass it on before this test closes.'
      : 'Your turn. Try a tiny change or a wild idea. Pass it on by Monday at 10:00 Lisbon time.',
    declined: 'Maybe next time. You can still follow the project here.',
    passed: 'Passed on. The next sitter can pick up any branch.',
  };
  panel.append(element('p', copy[status]));
  if (pilot) panel.append(element('small', 'Practice only. No need to publish anything on GitHub.'));
  else if (repo) panel.append(link('404 as a Service', repo));
  else panel.append(element('small', 'The repository is coming soon. You can share an idea here.'));
  if (status === 'holding' && repo && !pilot) {
    panel.append(element('small', 'To share code, open a pull request from your fork on GitHub. Enter the branch name here so the next person can find it.'));
  }
  showTrail(panel, history, pilot ? null : repo);
  if (status === 'holding') showTurn(panel, history, button, send);
  if (status === 'available' || status === 'busy') {
    const actions = element('div', '', 'stray-actions');
    if (status === 'available') actions.append(button('Take a turn', () => send({ action: 'take' }), 'primary'));
    actions.append(button(pilot ? 'Skip this test' : 'Skip this week', () => send({ action: 'decline' })));
    panel.append(actions);
  }
  panel.append(alert);
  root.replaceChildren(panel);
  root.hidden = false;
}
