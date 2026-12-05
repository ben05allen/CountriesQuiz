'use strict';

const svgNamespace = 'http://www.w3.org/2000/svg';
const get = id => document.getElementById(id);
const worldMap = get('world-map');
const mapViewport = get('map-viewport');
const mapLocation = get('map-location');
const guessArrow = get('guess-arrow');
const guessArrowShape = get('guess-arrow-shape');
const guessLabel = get('guess-label');
const roundLength = 10;
const firstGame = ['BRA', 'JPN', 'EGY', 'CAN', 'AUS', 'FRA', 'IND', 'ZAF', 'MEX', 'FIN'];
const languagePreference = 'atlas-club-language';
const compassPoints = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const distanceBands = [
  { id: 'close', limit: 0.12, length: 32 },
  { id: 'mid', limit: 0.30, length: 56 },
  { id: 'far', limit: Infinity, length: 82 },
];

const countries = new Map();
const markers = [];
const progress = Array.from({ length: roundLength }, () => document.createElement('span'));
get('round-progress').append(...progress);

let game;
let language;
let copy;
let keyboardCountry;
let drag;
let dragged = false;
let zoom = 1;
let centerX = atlas.width / 2;
let centerY = atlas.height / 2;
let view = { width: atlas.width, height: atlas.height };

function preferredLanguage() {
  try {
    return localStorage.getItem(languagePreference);
  } catch {
    return null;
  }
}

function countryName(country) {
  return language === 'ja' ? (japanesePlaces[country.id]?.[0] ?? country.name) : country.name;
}

function setLanguage(newLanguage) {
  language = newLanguage === 'ja' ? 'ja' : 'en';
  copy = translations[language];
  document.documentElement.lang = language;
  document.title = copy.pageTitle;
  document.querySelector('meta[name="description"]').content = copy.description;

  const toggle = get('language-toggle');
  toggle.lang = language === 'ja' ? 'en' : 'ja';
  toggle.setAttribute('aria-label', copy.switchLanguageLabel);
  get('language-label').textContent = copy.switchLanguage;

  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = copy[element.dataset.i18n];
  }
  for (const element of document.querySelectorAll('[data-i18n-label]')) {
    element.setAttribute('aria-label', copy[element.dataset.i18nLabel]);
  }
  for (const element of document.querySelectorAll('[data-region]')) {
    element.textContent = copy.regions[element.dataset.region];
  }
  for (const element of get('map-oceans').children) {
    element.textContent = copy.oceans[element.dataset.ocean];
  }
  for (const country of countries.values()) {
    country.shape.setAttribute('aria-label', countryName(country));
  }
  if (game) renderGameText();
}

function svgElement(tag, attributes) {
  const element = document.createElementNS(svgNamespace, tag);
  for (const [attribute, value] of Object.entries(attributes)) {
    element.setAttribute(attribute, value);
  }
  return element;
}

function drawWorld() {
  get('map-grid').setAttribute('d', atlas.grid);
  const paths = document.createDocumentFragment();
  const dots = document.createDocumentFragment();

  for (const feature of atlas.features) {
    const region = feature.region.toLowerCase().replaceAll(' ', '-');
    const isLand = feature.region === 'Antarctica' || feature.region === 'Seven seas (open ocean)';
    const shape = svgElement('path', {
      d: feature.path,
      class: `map-choice ${region}`,
      'data-shade': feature.shade,
    });
    paths.append(shape);

    if (isLand) {
      shape.classList.add('map-base');
      continue;
    }

    shape.setAttribute('data-country', feature.id);
    shape.setAttribute('role', 'button');
    shape.setAttribute('tabindex', '-1');
    const targets = [shape];

    if (feature.dot) {
      const dot = svgElement('circle', {
        cx: feature.point[0],
        cy: feature.point[1],
        'data-country': feature.id,
        class: `map-choice map-dot ${region}`,
      });
      dots.append(dot);
      markers.push(dot);
      targets.push(dot);
    }

    countries.set(feature.id, { ...feature, shape, targets });
  }

  get('country-shapes').append(paths);
  get('map-markers').append(dots);
  for (const { name, point } of atlas.oceans) {
    const label = svgElement('text', {
      x: point[0],
      y: point[1],
      class: 'ocean-label',
      'data-ocean': name,
      'text-anchor': 'middle',
    });
    get('map-oceans').append(label);
  }

  setKeyboardCountry(countries.get('DZA'));
}

function setKeyboardCountry(country, focus = false) {
  keyboardCountry?.shape.setAttribute('tabindex', '-1');
  keyboardCountry = country;
  country.shape.setAttribute('tabindex', '0');

  if (focus) {
    country.shape.focus({ preventScroll: true });
    if (!isInView(country.point, 0.045)) {
      [centerX, centerY] = country.point;
      updateView();
    }
  }
}

function moveKeyboardCountry(country, horizontal, vertical) {
  let neighbor;
  let nearest = Infinity;

  for (const candidate of countries.values()) {
    const dx = candidate.point[0] - country.point[0];
    const dy = candidate.point[1] - country.point[1];
    const forward = dx * horizontal + dy * vertical;
    if (forward <= 0) continue;

    const sideways = dx * vertical + dy * horizontal;
    const distance = forward + 2.5 * Math.abs(sideways) + sideways ** 2 / forward;
    if (distance < nearest) {
      neighbor = candidate;
      nearest = distance;
    }
  }

  if (neighbor) setKeyboardCountry(neighbor, true);
}

function clamp(number, min, max) {
  return Math.min(Math.max(number, min), max);
}

function updateView() {
  const { clientWidth: width, clientHeight: height } = worldMap;
  if (!width || !height) return;

  const ratio = width / height;
  const baseWidth = Math.max(atlas.width, atlas.height * ratio);
  const baseHeight = baseWidth / ratio;
  view = { width: baseWidth / zoom, height: baseHeight / zoom };

  const horizontalRoom = (baseWidth - view.width) / 2;
  const verticalRoom = (baseHeight - view.height) / 2;
  centerX = clamp(centerX, atlas.width / 2 - horizontalRoom, atlas.width / 2 + horizontalRoom);
  centerY = clamp(centerY, atlas.height / 2 - verticalRoom, atlas.height / 2 + verticalRoom);

  worldMap.setAttribute('viewBox', [
    centerX - view.width / 2, centerY - view.height / 2, view.width, view.height,
  ].join(' '));

  const unit = view.width / width;
  const radius = Math.min(4.5, 2.2 + (zoom - 1) * 0.5) * unit;
  for (const marker of markers) marker.setAttribute('r', radius);
  mapLocation.setAttribute('transform', `translate(${mapLocation.dataset.point || '0 0'}) scale(${unit})`);
  if (game.wrong) {
    const { point, angle } = game.wrong;
    guessArrow.setAttribute('transform', `translate(${point.join(' ')}) scale(${unit}) rotate(${angle})`);
  }

  get('zoom-out').disabled = zoom === 1;
  get('zoom-in').disabled = zoom === 16;
  mapViewport.classList.toggle('is-zoomed', zoom > 1);
}

function setZoom(factor) {
  zoom = clamp(zoom * factor, 1, 16);
  updateView();
}

function isInView([x, y], margin = 0) {
  return Math.abs(x - centerX) < view.width * (0.5 - margin)
    && Math.abs(y - centerY) < view.height * (0.5 - margin);
}

function resetView() {
  zoom = 1;
  centerX = atlas.width / 2;
  centerY = atlas.height / 2;
  updateView();
}

function updateMapChoices() {
  const target = game.rounds[game.index];
  const locked = game.finished || Boolean(game.results[game.index]);
  const wrong = game.wrong;
  mapViewport.classList.toggle('map-locked', locked);
  for (const country of countries.values()) {
    const isAnswer = !game.finished && locked && country === target;
    const isWrong = !locked && country === wrong?.country;
    const isMuted = !locked && game.hint && country.region !== target.region && !isWrong;

    country.shape.setAttribute('aria-disabled', String(locked));
    for (const element of country.targets) {
      element.classList.toggle('is-answer', isAnswer);
      element.classList.toggle('is-wrong', isWrong);
      element.classList.toggle('is-muted', isMuted);
    }
  }

  const showLocation = target && game.results[game.index] && !game.finished;
  mapLocation.setAttribute('visibility', showLocation ? 'visible' : 'hidden');
  if (showLocation) mapLocation.dataset.point = target.point.join(' ');

  guessArrow.setAttribute('visibility', wrong ? 'visible' : 'hidden');
  guessLabel.hidden = !wrong;
  if (wrong) {
    const { band } = wrong;
    const shoulder = 12 - band.length;
    guessArrowShape.setAttribute('d', `M -3 -6 V ${shoulder} H -9 L 0 ${-band.length} L 9 ${shoulder} H 3 V -6 Z`);
  }
  updateView();
}

function showQuestion(focus = false) {
  const country = game.rounds[game.index];
  get('country-flag').src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(country.flag)}`;
  get('country-flag').hidden = false;
  get('country-prompt').classList.remove('is-solved', 'is-skipped');
  get('country-prompt').hidden = false;
  get('instruction').hidden = false;
  get('question-actions').hidden = false;
  get('next-round').hidden = true;
  get('country-facts').hidden = true;
  get('summary').hidden = true;
  renderGameText();
  resetView();
  updateMapChoices();
  if (focus) get('country-name').focus();
}

function updateProgress() {
  get('score').textContent = game.score;
  get('score-total').textContent = ` / ${roundLength}`;
  get('streak').textContent = game.streak;
  get('round-label').textContent = game.finished ? copy.results : copy.round(game.index + 1, roundLength);
  for (const [index, segment] of progress.entries()) {
    const result = game.results[index];
    segment.className = result ? `is-${result}` : (index === game.index ? 'is-current' : '');
  }
}

function renderGameText() {
  updateProgress();
  if (game.finished) {
    get('summary-text').textContent = copy.summary(game.score, roundLength);
    get('announcement').textContent = '';
    return;
  }

  const country = game.rounds[game.index];
  const result = game.results[game.index];
  const name = countryName(country);
  get('country-name').textContent = name;
  get('prompt-kicker').textContent = result ? copy[result] : copy.findCountry;
  get('hint-label').textContent = game.hint ? copy.hideHint : copy.hint;
  get('show-hint').setAttribute('aria-pressed', String(game.hint));

  if (!result) {
    showFeedback();
    return;
  }

  const capitalLabel = country.capitals.length > 1 ? copy.capitals : copy.capital;
  const japaneseCapitals = language === 'ja' ? japanesePlaces[country.id]?.slice(1) : null;
  const capitals = japaneseCapitals?.length ? japaneseCapitals.join('、') : country.capitals.join(', ');
  const population = country.population.toLocaleString(language);
  get('capital-label').textContent = capitalLabel;
  get('capital').textContent = capitals;
  get('population').textContent = population;
  get('population-year').textContent = copy.populationYear(atlas.year);
  get('next-round').textContent = game.index + 1 === roundLength ? copy.seeResults : copy.next;
  get('announcement').textContent = copy.answer(result === 'solved', name, capitalLabel, capitals, population, atlas.year);
}

function randomRounds() {
  const pool = [...countries.values()].filter(country => country.capitals);
  for (let index = pool.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  return pool.slice(0, roundLength);
}

function startGame({ random = false, focus = false } = {}) {
  game = {
    rounds: random ? randomRounds() : firstGame.map(id => countries.get(id)),
    index: 0,
    results: [],
    score: 0,
    streak: 0,
    finished: false,
    wrong: null,
    hint: false,
  };
  showQuestion(focus);
}

function getGuessClue(point, target) {
  const dx = target[0] - point[0];
  const dy = target[1] - point[1];
  const octant = (Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8;
  const abbreviation = compassPoints[octant];
  const relativeDistance = Math.hypot(dx, dy) / atlas.width;
  const band = distanceBands.find(({ limit }) => relativeDistance <= limit);
  return { point, angle: octant * 45, abbreviation, band };
}

function showFeedback() {
  const feedback = get('feedback');
  const region = copy.regions[game.rounds[game.index].region];
  const wrong = game.wrong;
  let message = '';
  if (wrong) {
    const { country, abbreviation, band } = wrong;
    message = copy.wrong(countryName(country), copy.directions[abbreviation], abbreviation, copy.distanceMessages[band.id]);
    guessLabel.textContent = copy.mapClue(abbreviation, copy.distanceLabels[band.id]);
  } else if (game.hint) {
    message = copy.areaHint(region);
  }
  feedback.hidden = !message;
  feedback.textContent = message;
  feedback.classList.toggle('is-wrong', Boolean(wrong));
  get('announcement').textContent = feedback.textContent;
}

function chooseCountry(country, { keyboard = false, point = country.point } = {}) {
  if (game.finished || game.results[game.index]) return;

  setKeyboardCountry(country);
  if (country === game.rounds[game.index]) {
    finishRound('solved', keyboard);
    return;
  }

  game.wrong = { country, ...getGuessClue(point, game.rounds[game.index].point) };
  game.streak = 0;
  renderGameText();
  updateMapChoices();
}

function finishRound(result, keyboard) {
  const country = game.rounds[game.index];
  const solved = result === 'solved';
  game.wrong = null;
  game.results[game.index] = result;
  if (solved) {
    game.score += 1;
    game.streak += 1;
  } else {
    game.streak = 0;
  }

  get('country-prompt').classList.add(`is-${result}`);
  get('instruction').hidden = true;
  get('feedback').hidden = true;
  get('country-facts').hidden = false;
  get('question-actions').hidden = true;

  const next = get('next-round');
  next.hidden = false;

  if (!isInView(country.point, 0.04) || (country.dot && zoom < 2)) {
    [centerX, centerY] = country.point;
    if (country.dot) zoom = Math.max(zoom, 2.5);
  }

  renderGameText();
  updateMapChoices();

  if (keyboard) {
    next.focus();
  } else if (window.matchMedia('(max-width: 720px)').matches) {
    get('country-prompt').scrollIntoView({ block: 'nearest' });
  }
}

worldMap.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  dragged = false;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, centerX, centerY };
});

worldMap.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!dragged) {
    if (Math.hypot(dx, dy) < 5) return;
    dragged = true;
    worldMap.setPointerCapture(event.pointerId);
    mapViewport.classList.add('is-dragging');
  }

  const scale = view.width / worldMap.clientWidth;
  centerX = drag.centerX - dx * scale;
  centerY = drag.centerY - dy * scale;
  updateView();
});

function stopDrag(event) {
  if (!drag || drag.id !== event.pointerId) return;
  drag = null;
  mapViewport.classList.remove('is-dragging');
}

worldMap.addEventListener('pointerup', stopDrag);
worldMap.addEventListener('pointercancel', stopDrag);
worldMap.addEventListener('lostpointercapture', stopDrag);
worldMap.addEventListener('pointerleave', event => {
  if (!dragged) stopDrag(event);
});

worldMap.addEventListener('click', event => {
  if (dragged && event.detail !== 0) return;
  const country = countries.get(event.target.dataset.country);
  if (!country) return;
  if (event.detail === 0) {
    chooseCountry(country, { keyboard: true });
    return;
  }

  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(worldMap.getScreenCTM().inverse());
  chooseCountry(country, { point: [point.x, point.y] });
});

const arrowDirections = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

worldMap.addEventListener('keydown', event => {
  const country = countries.get(event.target.dataset.country);
  if (!country || game.finished || game.results[game.index]) return;
  const direction = arrowDirections[event.key];
  if (direction) {
    event.preventDefault();
    moveKeyboardCountry(country, ...direction);
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    chooseCountry(country, { keyboard: true });
  }
});

get('zoom-in').addEventListener('click', () => setZoom(1.6));
get('zoom-out').addEventListener('click', () => setZoom(1 / 1.6));
get('reset-view').addEventListener('click', resetView);

get('show-hint').addEventListener('click', () => {
  game.hint = !game.hint;
  game.wrong = null;
  renderGameText();
  updateMapChoices();
});

get('skip').addEventListener('click', event => finishRound('skipped', event.detail === 0));

get('next-round').addEventListener('click', event => {
  if (game.index + 1 < roundLength) {
    game.index += 1;
    game.hint = false;
    game.wrong = null;
    showQuestion(event.detail === 0);
    return;
  }

  game.finished = true;
  get('country-prompt').hidden = true;
  get('country-facts').hidden = true;
  get('next-round').hidden = true;
  get('summary').hidden = false;
  renderGameText();
  resetView();
  updateMapChoices();
  get('summary-title').focus();
});

get('play-again').addEventListener('click', () => startGame({ random: true, focus: true }));
get('restart').addEventListener('click', () => startGame({ focus: true }));
get('open-help').addEventListener('click', () => get('help-dialog').showModal());
get('language-toggle').addEventListener('click', () => {
  setLanguage(language === 'en' ? 'ja' : 'en');
  try {
    localStorage.setItem(languagePreference, language);
  } catch {
    // The language can still change when browser storage is unavailable.
  }
});

drawWorld();
setLanguage(preferredLanguage());
startGame();
new ResizeObserver(updateView).observe(worldMap);
