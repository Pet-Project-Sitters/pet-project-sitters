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
const reload = document.querySelector('#reload');
const contact = document.querySelector('#contact');

let state;
let placeId;
let options = [];
let activeOption = -1;
let searchTimer;
let pendingSearch;

function syncTheme() {
  document.documentElement.dataset.scheme = miniApp?.colorScheme === 'dark' ? 'dark' : 'light';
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

function renderLocation() {
  const inPerson = form.elements.mode.value !== 'online';
  location.hidden = !inPerson;
  city.disabled = !inPerson;
  city.required = inPerson;
  if (!inPerson) hideSuggestions();
  updateCityValidity();
}

function setBusy(busy) {
  action.disabled = busy;
  cancel.disabled = busy;
}

function render(data) {
  state = data;
  round.hidden = false;
  document.querySelector('#date').textContent = data.roundLabel;
  document.querySelector('#badge').textContent = data.enrolled ? 'Joined' : 'Open';
  action.textContent = data.enrolled ? 'Save preferences' : 'Join next round';
  cancel.hidden = !data.enrolled;
  form.elements.mode.value = data.preferences.mode;
  hideSuggestions();
  placeId = data.preferences.placeId;
  city.value = data.preferences.city ?? '';
  renderLocation();

  const latest = data.lastMatch;
  match.hidden = !latest;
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
  if (result.account) render(result.account);
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function load() {
  reload.hidden = true;
  setBusy(true);
  try {
    render(await request('/api/me'));
    feedback.textContent = '';
  } catch (error) {
    feedback.textContent = error.message;
    reload.hidden = false;
  } finally {
    setBusy(false);
  }
}

async function changeEnrollment(method, data) {
  setBusy(true);
  feedback.textContent = '';
  const alreadyEnrolled = state.enrolled;
  try {
    render(await request('/api/enrollment?round=' + encodeURIComponent(state.round), method, data));
    feedback.textContent = method === 'DELETE' ? 'Your enrollment was cancelled.' :
      (alreadyEnrolled ? 'Preferences saved.' : 'You’re on the list.');
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    setBusy(false);
  }
}

form.addEventListener('change', renderLocation);
form.addEventListener('submit', event => {
  event.preventDefault();
  void changeEnrollment('PUT', { mode: form.elements.mode.value, placeId });
});
cancel.addEventListener('click', () => void changeEnrollment('DELETE'));

contact.addEventListener('click', event => {
  if (contact.href.startsWith('https://t.me/') && miniApp.openTelegramLink) {
    event.preventDefault();
    miniApp.openTelegramLink(contact.href);
  }
});
reload.addEventListener('click', load);

syncTheme();
miniApp?.onEvent?.('themeChanged', syncTheme);
miniApp?.ready();
miniApp?.expand();

if (miniApp?.initData) await load();
else feedback.textContent = 'Open Pet Project Sitters from the Telegram chat to join a round.';
