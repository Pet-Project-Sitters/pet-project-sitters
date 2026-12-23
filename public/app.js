import { mountStray } from './stray.js';
import { setupAdmin } from './pilot.js';
import { enrollmentFor, formatsByMode } from './formats.js';

const miniApp = window.Telegram?.WebApp;
const round = document.querySelector('#round');
const match = document.querySelector('#match');
const form = document.querySelector('#enrollment');
const action = document.querySelector('#enroll');
const cancel = document.querySelector('#cancel');
const location = document.querySelector('#location');
const city = document.querySelector('#city');
const cityOptions = document.querySelector('#city-options');
const cityStatus = document.querySelector('#city-status');
const matchNote = document.querySelector('#match-note');
const feedback = document.querySelector('#feedback');
const welcome = document.querySelector('#welcome');
const reload = document.querySelector('#reload');
const contact = document.querySelector('#contact');
const ideas = document.querySelector('#chat-ideas');
const story = document.querySelector('#story');
const storyContact = document.querySelector('#story-contact');
const format = form.querySelector('fieldset');
const choices = [...format.querySelectorAll('input[name="formats"]')];
const formatHelp = document.querySelector('#format-help');
const formatTitle = document.querySelector('#format-title');
const guide = document.querySelector('#guide');
const guideError = document.querySelector('#guide-error');
const help = document.querySelector('#help');
const proceed = document.querySelector('#continue');
const intro = document.querySelector('#intro');
const edit = document.querySelector('#edit');
const discard = document.querySelector('#discard');
const date = document.querySelector('#date');
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

let state;
let placeId;
let options = [];
let activeOption = -1;
let searchTimer;
let pendingSearch;

const community = document.querySelector('#community');
const openTest = document.querySelector('#open-test');
const testBanner = document.querySelector('#test-banner');
const testStatus = document.querySelector('#test-status');
const backWeekly = document.querySelector('#back-weekly');
const refreshTest = document.querySelector('#refresh-test');
const stray = document.querySelector('#stray');
const openStray = document.querySelector('#open-stray');
let inTest = false;
let generation = 0;

async function showStray(manual = false) {
  const view = generation;
  try {
    const data = await request('/api/stray' + (inTest ? '?pilot=1' : ''));
    if (view !== generation || (!manual && !data.eligible)) return;
    mountStray(stray, request, data);
    stray.hidden = false;
    if (manual) stray.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (manual && view === generation) {
      stray.hidden = false;
      stray.textContent = error.message;
    }
  }
}

async function loadCommunity() {
  const view = ++generation;
  try {
    const { owner, pilot } = await request('/api/community');
    if (view !== generation) return;
    community.hidden = false;
    document.querySelector('#open-admin').hidden = !owner;
    openTest.hidden = !pilot;
    openTest.textContent = pilot?.drawn ? 'Test result' : 'Test round';
    if (state.lastMatch?.name === null && stray.hidden) void showStray();
  } catch {
    // Group tools must never block normal signup or withdrawal.
    if (view === generation) community.hidden = true;
  }
}

function renderTest(pilot) {
  ++generation;
  inTest = true;
  state = pilot;
  round.hidden = community.hidden = true;
  testBanner.hidden = false;
  testStatus.textContent = '';
  document.querySelector('#test-title').textContent = 'Test round #' + pilot.id;
  document.querySelector('#match-title').textContent = 'Test result';
  match.hidden = !pilot.drawn;
  form.hidden = pilot.drawn;
  stray.hidden = true;
  stray.replaceChildren();
  feedback.textContent = '';
  if (pilot.drawn) {
    const result = pilot.match;
    renderMatch({ ...result, date: '', note: result.name && !result.url
      ? [result.note, 'Find your partner in the group.'].filter(Boolean).join(' · ') : result.note });
    if (result.name === null) void showStray();
  } else {
    renderForm();
  }
}

async function testRound(method = 'GET', data) {
  setBusy(true);
  testStatus.textContent = 'Checking the test round…';
  try {
    const pilot = method === 'GET' ? (await request('/api/community')).pilot
      : await request('/api/pilot?id=' + state.id, method, data);
    if (!pilot) {
      await returnWeekly();
      feedback.textContent = 'The test round has ended.';
      return;
    }
    renderTest(pilot);
    if (method === 'GET' && !pilot.drawn && pilot.enrolled) testStatus.textContent = 'Waiting for the owner to draw.';
    document.querySelector('#test-title').focus();
  } catch (error) {
    if (inTest) testStatus.textContent = error.message;
    else feedback.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

async function returnWeekly() {
  ++generation;
  inTest = false;
  testBanner.hidden = match.hidden = stray.hidden = form.hidden = true;
  stray.replaceChildren();
  document.querySelector('#match-title').textContent = 'Latest match';
  feedback.textContent = '';
  welcome.hidden = false;
  await load();
}

backWeekly.onclick = returnWeekly;
openTest.onclick = refreshTest.onclick = () => testRound();
openStray.onclick = () => {
  if (stray.hidden) void showStray(true);
  else stray.hidden = true;
};
setupAdmin(request, loadCommunity);

function syncTheme() {
  const dark = miniApp?.colorScheme === 'dark';
  document.documentElement.dataset.scheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--sky').trim();
}

function hideSuggestions() {
  clearTimeout(searchTimer);
  pendingSearch?.abort();
  pendingSearch = undefined;
  options = [];
  activeOption = -1;
  cityOptions.replaceChildren();
  cityOptions.hidden = true;
  city.setAttribute('aria-expanded', 'false');
  city.removeAttribute('aria-activedescendant');
  cityStatus.textContent = '';
}

function updateCityValidity() {
  document.querySelector('#city-help span').textContent = placeId ? 'City selected.' : 'Pick a suggestion.';
  city.setCustomValidity(!city.disabled && !placeId && city.value ? 'Select a city from the suggestions.' : '');
}

function selectPlace(place) {
  placeId = place.id;
  city.value = place.label;
  hideSuggestions();
  updateCityValidity();
  city.focus();
}

function showSuggestions(places) {
  options = places;
  cityOptions.hidden = !options.length;
  city.setAttribute('aria-expanded', String(Boolean(options.length)));
  cityStatus.textContent = options.length
    ? options.length + (options.length === 1 ? ' suggestion' : ' suggestions')
    : 'No cities found. Try a different spelling.';
  cityOptions.replaceChildren(...options.map((place, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    item.setAttribute('role', 'presentation');
    button.type = 'button';
    button.tabIndex = -1;
    button.id = 'city-option-' + index;
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', 'false');
    button.textContent = place.label;
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => selectPlace(place));
    item.append(button);
    return item;
  }));
  if (options.length && document.activeElement === city) {
    cityOptions.firstElementChild.scrollIntoView({ block: 'nearest' });
  }
}

function searchCity() {
  hideSuggestions();
  const query = city.value.trim();
  if (placeId || city.disabled || query.length < 2) return;
  searchTimer = setTimeout(async () => {
    const search = new AbortController();
    pendingSearch = search;
    try {
      const result = await request('/api/places?q=' + encodeURIComponent(query), 'GET', undefined, search.signal);
      if (pendingSearch === search) showSuggestions(result.places);
    } catch (error) {
      if (pendingSearch === search) cityStatus.textContent = error.message || 'Could not load suggestions. Try again.';
    }
  }, 180);
}

city.addEventListener('input', () => {
  placeId = null;
  updateCityValidity();
  searchCity();
});
city.addEventListener('focus', searchCity);
location.addEventListener('focusout', event => {
  if (!location.contains(event.relatedTarget)) hideSuggestions();
});
city.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !cityOptions.hidden) {
    event.preventDefault();
    event.stopPropagation();
    hideSuggestions();
  } else if (event.key === 'Enter' && activeOption >= 0) {
    event.preventDefault();
    selectPlace(options[activeOption]);
  } else if (options.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    const previous = cityOptions.querySelector('[aria-selected="true"]');
    previous?.setAttribute('aria-selected', 'false');
    activeOption = event.key === 'ArrowDown'
      ? (activeOption + 1) % options.length
      : (activeOption > 0 ? activeOption - 1 : options.length - 1);
    const option = document.querySelector('#city-option-' + activeOption);
    option.setAttribute('aria-selected', 'true');
    city.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }
});

function selectedFormats() {
  return choices.filter(choice => choice.checked).map(choice => choice.value);
}

function renderFormats() {
  const selected = selectedFormats();
  action.disabled = !selected.length;
  const inPerson = !form.classList.contains('summary') && selected.includes('in_person');
  location.hidden = !inPerson;
  city.disabled = !inPerson;
  city.required = inPerson;
  if (!inPerson) hideSuggestions();
  updateCityValidity();
}

function setBusy(busy) {
  action.disabled = busy || !selectedFormats().length;
  cancel.disabled = busy;
  help.disabled = ideas.disabled = busy;
  openTest.disabled = backWeekly.disabled = refreshTest.disabled = busy;
  document.querySelector('#open-admin').disabled = busy;
  edit.disabled = busy;
  discard.disabled = busy;
  format.disabled = busy || form.classList.contains('summary');
  city.disabled = busy || location.hidden;
}

function renderForm(editing = false, draft = null) {
  const { enrolled } = state;
  const preferences = state.preferences ?? draft;
  const summary = enrolled && !editing;
  form.hidden = false;
  form.classList.toggle('summary', summary);
  document.querySelector('#confirmation').hidden = !summary;
  formatTitle.textContent = summary ? 'You’re in' : 'Meeting formats';
  formatHelp.hidden = summary;
  action.querySelector('span').textContent = enrolled ? 'Save changes' : inTest ? 'Join test round' : 'Join next round';
  cancel.textContent = inTest ? 'Leave test round' : 'Leave round';
  document.querySelector('#confirmation').textContent = inTest ? 'Refresh here after the draw.' : 'We’ll send the result in Telegram.';
  help.hidden = inTest;
  action.hidden = summary;
  cancel.hidden = edit.hidden = !summary;
  discard.hidden = !editing;
  document.querySelector('#hint').hidden = enrolled || inTest;
  format.disabled = summary;
  // A new round needs a fresh choice, especially after an in-person-only draw.
  const selected = preferences ? formatsByMode[preferences.mode] : [];
  for (const choice of choices) {
    choice.checked = selected.includes(choice.value);
    choice.closest('label').hidden = summary && !choice.checked;
  }
  const savedCity = document.querySelector('#summary-city');
  savedCity.hidden = !summary || !preferences?.city;
  savedCity.textContent = preferences?.city ?? '';
  hideSuggestions();
  placeId = preferences?.placeId;
  city.value = preferences?.city ?? '';
  renderFormats();
}

function render(data, draft = null) {
  state = data;
  intro.hidden = welcome.hidden = guide.hidden = true;
  round.hidden = false;
  date.dateTime = data.round;
  const day = new Date(data.round);
  date.textContent = day.getUTCDate() + ' ' + month.format(day);
  date.setAttribute('aria-label', data.roundLabel);
  renderForm(false, draft);

  renderMatch(data.lastMatch);
  void loadCommunity();
}

function renderMatch(latest) {
  match.hidden = !latest;
  ideas.hidden = !latest?.name;
  if (latest) {
    document.querySelector('#match-name').textContent = latest.name ?? 'No match this round';
    document.querySelector('#match-date').textContent = latest.date;
    matchNote.hidden = !latest.note;
    matchNote.textContent = latest.note ?? '';
    contact.hidden = !latest.url;
    if (latest.url) contact.href = latest.url;
    else contact.removeAttribute('href');
  }
}

async function request(path, method = 'GET', data, signal) {
  const headers = { authorization: 'tma ' + miniApp.initData };
  if (data) headers['content-type'] = 'application/json';
  const response = await fetch(path, { method, headers, body: JSON.stringify(data), signal });
  const result = await response.json();
  if (response.status === 409 && result.account) {
    throw Object.assign(new Error(result.error), { currentRound: result.account });
  }
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function load() {
  reload.hidden = true;
  welcome.removeAttribute('data-error');
  welcome.textContent = 'Loading your round…';
  setBusy(true);
  try {
    const account = await request('/api/me');
    if (account.showIntro) {
      showGuide();
    } else {
      render(account);
    }
  } catch (error) {
    welcome.setAttribute('data-error', '');
    welcome.textContent = error.message;
    reload.hidden = false;
  } finally {
    setBusy(false);
  }
}

async function changeEnrollment(method, data) {
  if (inTest) return testRound(method, data);
  setBusy(true);
  feedback.textContent = '';
  feedback.removeAttribute('data-error');
  const alreadyEnrolled = state.enrolled;
  try {
    render(await request('/api/enrollment?round=' + encodeURIComponent(state.round), method, data));
    formatTitle.focus();
    feedback.textContent = method === 'DELETE' ? 'You left this round.' :
      (alreadyEnrolled ? 'Changes saved.' : '');
  } catch (error) {
    if (error.currentRound) {
      // Only a new signup can carry a draft over. Never replay a write.
      const rolledOver = error.currentRound.round !== state.round;
      const draft = rolledOver && method === 'PUT' && !alreadyEnrolled && !error.currentRound.enrolled
        ? { ...data, city: data.placeId ? city.value : null } : null;
      render(error.currentRound, draft);
      if (draft) error.message = 'The draw closed. Check the new date before joining.';
      formatTitle.focus();
    }
    feedback.toggleAttribute('data-error', true);
    feedback.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

function showGuide() {
  welcome.hidden = round.hidden = match.hidden = form.hidden = true;
  intro.hidden = guide.hidden = false;
  proceed.querySelector('span').textContent = state ? 'Back' : 'Get started';
  window.scrollTo(0, 0);
  document.querySelector('#help-title').focus({ preventScroll: true });
}

function closeHelp() {
  guide.hidden = intro.hidden = true;
  round.hidden = form.hidden = false;
  match.hidden = !state.lastMatch;
  help.focus();
}

help.addEventListener('click', showGuide);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !guide.hidden && state) closeHelp();
});
proceed.addEventListener('click', async () => {
  if (state) return closeHelp();
  proceed.disabled = true;
  guideError.textContent = '';
  try {
    render(await request('/api/onboarding', 'PUT'));
    window.scrollTo(0, 0);
    formatTitle.focus({ preventScroll: true });
  } catch (error) {
    guideError.textContent = error.message;
  } finally {
    proceed.disabled = false;
  }
});
edit.addEventListener('click', () => {
  feedback.textContent = '';
  renderForm(true);
  form.querySelector(':checked').focus();
});
discard.addEventListener('click', () => {
  feedback.textContent = '';
  renderForm();
  edit.focus();
});
form.addEventListener('change', () => {
  feedback.textContent = '';
  renderFormats();
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (action.hidden || action.disabled) return;
  const enrollment = enrollmentFor(selectedFormats(), placeId);
  if (enrollment) void changeEnrollment('PUT', enrollment);
});
cancel.addEventListener('click', () => void changeEnrollment('DELETE'));

const nativeBack = miniApp?.isVersionAtLeast?.('6.1') ? miniApp.BackButton : null;
function closeStory() {
  story.close();
}

ideas.addEventListener('click', () => {
  const partner = inTest ? state?.match : state?.lastMatch;
  if (!partner?.name || story.open) return;
  document.querySelector('#story-name').textContent = partner.name;
  storyContact.hidden = !partner.url;
  if (partner.url) storyContact.href = partner.url;
  else storyContact.removeAttribute('href');
  document.querySelector('#story-lookup').hidden = Boolean(partner.url);
  story.showModal();
  story.scrollTop = 0;
  nativeBack?.onClick(closeStory);
  nativeBack?.show();
});
document.querySelector('#story-back').addEventListener('click', closeStory);
story.addEventListener('close', () => {
  nativeBack?.offClick(closeStory);
  nativeBack?.hide();
  ideas.focus({ preventScroll: true });
});

function openContact(event) {
  const { href } = event.currentTarget;
  if (href.startsWith('https://t.me/') && miniApp.openTelegramLink) {
    event.preventDefault();
    miniApp.openTelegramLink(href);
  }
}
contact.addEventListener('click', openContact);
storyContact.addEventListener('click', openContact);
reload.addEventListener('click', load);

syncTheme();
miniApp?.onEvent?.('themeChanged', syncTheme);
miniApp?.ready();
miniApp?.expand();

if (miniApp?.initData) await load();
else welcome.textContent = 'Open Pet Project Sitters from the Telegram chat to join a round.';
