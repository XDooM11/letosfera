import { makeMap } from './map.js';
import { byId, escapeHTML as esc, icon, integer, regions, searchKey, typeNames } from './ui.js';
import { comparison, detail, legend, rankingTable, regionOptions, shortlist } from './views.js';

const pages = {
  map: ['GLOBÁLNÍ ATLAS LETECKÉ DOPRAVY', 'Světová letiště', 'Prozkoumejte světové uzly a porovnejte jejich osobní dopravu.'],
  ranking: ['OSOBNÍ LETECKÁ DOPRAVA', 'Žebříčky letišť', 'Nejrušnější letiště světa podle počtu odbavených cestujících.'],
  compare: ['SROVNÁNÍ LETIŠŤ', 'Porovnání letišť', 'Porovnejte statistiky, dráhy a vzdušnou vzdálenost mezi dvěma letišti.'],
};
const formats = new Intl.DisplayNames(['cs'], { type: 'region' });
const counts = { 2025: 20, 2012: 25 };
const typeOptions = { ...typeNames };
const layerKeys = ['traffic', 'airports', 'grid', 'borders'];
const search = byId('airport-search');
const results = byId('search-results');
const mapSelector = byId('map-region');
const typeSelector = byId('map-type');
const state = { view: 'map', year: 2025, region: '', type: '', airportId: '', compareIds: [], filtered: [],
  layers: Object.fromEntries(layerKeys.map((key) => [key, true])) };
let airports = [];
let byAirport = new Map();
let runwayData;
let runwaysPending = false;
let runwayLoad;
let map;
let searchMatches = [];
let searchIndex = -1;

function renderIcons(scope = document) {
  for (const placeholder of scope.querySelectorAll('i[data-icon]')) {
    if (!placeholder.firstElementChild) placeholder.innerHTML = icon(placeholder.dataset.icon);
  }
}

async function loadJSON(file) {
  const response = await fetch(`./data/${file}.json`);
  if (!response.ok) throw new Error(`Data ${file}: HTTP ${response.status}`);
  return response.json();
}

function announce(message) { byId('announcement').textContent = message; }
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function airportFromCode(value) {
  const code = value?.toUpperCase();
  return byAirport.get(code) || (code ? airports.find((a) => a.iata === code || a.icao === code) : undefined);
}

function readLocation() {
  const query = new URLSearchParams(location.search);
  state.view = Object.hasOwn(pages, query.get('view')) ? query.get('view') : 'map';
  state.year = query.get('year') === '2012' ? 2012 : 2025;
  state.region = Object.hasOwn(regions, query.get('region')) ? query.get('region') : '';
  state.type = Object.hasOwn(typeOptions, query.get('type')) ? query.get('type') : '';
  state.airportId = airportFromCode(query.get('airport'))?.id || '';
  state.compareIds = [...new Set((query.get('pair') || '').split(',').map((code) => airportFromCode(code)?.id).filter(Boolean))].slice(0, 2);
  const layers = query.get('layers');
  state.layers = Object.fromEntries(layerKeys.map((key) => [key, layers === null || layers.split(',').includes(key)]));
}

function syncLocation() {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({ view: state.view === 'map' ? '' : state.view,
    year: state.year === 2025 ? '' : state.year, region: state.region, type: state.type,
    airport: state.airportId, pair: state.compareIds.join(','),
  })) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  const visibleLayers = layerKeys.filter((key) => state.layers[key]);
  if (visibleLayers.length === layerKeys.length) url.searchParams.delete('layers');
  else url.searchParams.set('layers', visibleLayers.join(','));
  history.replaceState(null, '', url);
}

const currentAirport = () => byAirport.get(state.airportId);
const comparedAirports = () => state.compareIds.map((id) => byAirport.get(id)).filter(Boolean);
const rank = (items, year) => items.filter((a) => a.traffic[year]).sort((a, b) => a.traffic[year][0] - b.traffic[year][0]);

function getRunways(airport) { return runwayData && (runwayData[airport.id] || []); }

function fetchRunways() {
  if (runwayData || runwayLoad) return;
  runwaysPending = true;
  runwayLoad = loadJSON('runways').then((data) => { runwayData = data; }).catch(() => {
    announce('Data o drahách nejsou momentálně dostupná.');
  }).finally(() => {
    runwaysPending = false;
    runwayLoad = null;
    const active = document.activeElement;
    renderPanels();
    restoreFocus(active);
  });
}

function renderPanels() {
  const selected = currentAirport();
  if (state.view === 'map') {
    const sidebar = byId('map-sidebar');
    sidebar.innerHTML = selected ? detail(selected, state, getRunways(selected), runwaysPending)
      : shortlist(rank(state.filtered, state.year), state.year, counts[state.year]);
    if (selected && !runwayData && !runwaysPending) {
      sidebar.querySelector('.detail-facts').insertAdjacentHTML('beforebegin',
        '<p class="small-note runway-error">Údaje o drahách jsou nedostupné. <button class="text-link" type="button" data-retry-runways>Zkusit znovu</button></p>');
    }
    renderIcons(sidebar);
  } else if (state.view === 'ranking') {
    const matches = airports.filter((a) => !state.region || a.region === state.region);
    byId('ranking-view').innerHTML = rankingTable(state, rank(matches, state.year));
  } else {
    const panel = byId('compare-view');
    panel.innerHTML = comparison(comparedAirports(), rank(airports, 2025), getRunways, runwaysPending);
    if (state.compareIds.length && !runwayData && !runwaysPending) {
      panel.insertAdjacentHTML('beforeend', '<p class="small-note runway-error">Údaje o drahách jsou nedostupné. <button class="text-link" type="button" data-retry-runways>Zkusit znovu</button></p>');
    }
  }
}

function render() {
  const selected = currentAirport();
  const compared = comparedAirports();
  if (runwayData === undefined && ((state.view === 'map' && selected) || (state.view === 'compare' && compared.length))) {
    // Start on entry only. A later retry is explicit when the request fails.
    runwayData = null;
    fetchRunways();
  }
  state.filtered = airports.filter((a) => (!state.region || a.region === state.region) && (!state.type || a.type === state.type));
  const [kicker, title, description] = pages[state.view];
  byId('view-kicker').textContent = kicker;
  byId('page-title').textContent = title;
  byId('page-desc').textContent = description;
  document.title = `Aeroatlas — ${title}`;
  byId('headline-metrics').hidden = state.view !== 'map';
  for (const view of Object.keys(pages)) byId(`${view}-view`).hidden = state.view !== view;
  for (const button of document.querySelectorAll('.navigation [data-view]')) {
    if (button.dataset.view === state.view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  const badge = byId('compare-badge');
  badge.textContent = compared.length;
  badge.hidden = !compared.length;
  mapSelector.value = state.region;
  typeSelector.value = state.type;
  for (const key of layerKeys) byId(`layer-${key}`).checked = state.layers[key];
  byId('map-no-results').hidden = state.filtered.length > 0;
  byId('map-inventory').textContent = `${integer.format(state.filtered.length)} letišť ve výběru`;
  const mapLegend = byId('map-legend');
  mapLegend.innerHTML = legend({ ...state, compared });
  mapLegend.hidden = !mapLegend.innerHTML.trim();
  map.resize();
  map.update({ airports: state.filtered, year: state.year, layers: state.layers, selected, compared });
  renderPanels();
  syncLocation();
}

function restoreFocus(previous) {
  if (!previous || previous.isConnected) return;
  for (const name of ['year', 'region', 'compareAirport', 'retryRunways']) {
    if (!Object.hasOwn(previous.dataset, name)) continue;
    const attr = name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
    const replacement = byId(`${state.view}-view`).querySelector(`[data-${attr}="${CSS.escape(previous.dataset[name])}"]`);
    if (replacement && replacement.getClientRects().length) replacement.focus({ preventScroll: true });
    else if (state.view === 'compare' || state.view === 'map') {
      (byId(`${state.view}-view`).querySelector('[data-focus-search]') || byId('page-title')).focus({ preventScroll: true });
    }
    return;
  }
}

function redraw() {
  const focused = document.activeElement;
  render();
  restoreFocus(focused);
}

function changePage(view, focusHeading = false) {
  if (!Object.hasOwn(pages, view)) return;
  state.view = view;
  render();
  if (focusHeading) byId('page-title').focus({ preventScroll: true });
}

function openAirport(airport, focusMap = false) {
  if (!airport) return;
  state.view = 'map';
  state.airportId = airport.id;
  closeSearch();
  search.value = '';
  render();
  if (focusMap) map.focus(airport);
  const focus = byId('airport-detail');
  focus.focus({ preventScroll: true });
  if (matchMedia('(max-width: 860px)').matches) focus.scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'nearest' });
  announce(`Vybráno letiště ${airport.name}.`);
}

function toggleCompare(airport) {
  if (!airport) return;
  if (state.compareIds.includes(airport.id)) {
    state.compareIds = state.compareIds.filter((id) => id !== airport.id);
    announce(`${airport.name} odebráno z porovnání.`);
  } else if (state.compareIds.length < 2) {
    state.compareIds = [...state.compareIds, airport.id];
    announce(`${airport.name} přidáno k porovnání.`);
  } else {
    announce('Porovnat lze dvě letiště. Nejdříve jedno odeberte.');
    changePage('compare', true);
    showSearchHint('Nejdříve odeberte jedno ze dvou porovnávaných letišť.');
    return;
  }
  redraw();
}

function showSearchHint(message) {
  results.innerHTML = `<p class="search-state" role="option" aria-disabled="true">${esc(message)}</p>`;
  results.hidden = false;
  search.setAttribute('aria-expanded', 'true');
}

function closeSearch() {
  results.hidden = true;
  searchMatches = [];
  searchIndex = -1;
  search.setAttribute('aria-expanded', 'false');
  search.removeAttribute('aria-activedescendant');
}

function updateSearch() {
  const query = searchKey(search.value.trim());
  if (!query) { closeSearch(); return; }
  if (query.length < 2) { closeSearch(); showSearchHint('Zadejte alespoň dva znaky.'); return; }
  const terms = query.split(/\s+/);
  const matched = [];
  for (const airport of airports) {
    if (!terms.every((term) => airport.search.includes(term))) continue;
    if (state.view === 'compare' && state.compareIds.includes(airport.id)) continue;
    const codes = airport.codes;
    const relevance = codes.includes(query) ? 0 : codes.some((code) => code.startsWith(query)) ? 1
      : airport.cityKey.startsWith(query) ? 2 : airport.nameKey.startsWith(query) ? 3 : 4;
    matched.push([airport, relevance, airport.traffic[2025]?.[0] ?? (airport.scheduled ? 100 : 200)]);
  }
  matched.sort((a, b) => a[1] - b[1] || a[2] - b[2] || (a[0].name < b[0].name ? -1 : 1));
  searchMatches = matched.slice(0, 10).map(([a]) => a);
  searchIndex = -1;
  search.removeAttribute('aria-activedescendant');
  if (!searchMatches.length) { showSearchHint('Žádné letiště neodpovídá dotazu.'); return; }
  results.innerHTML = searchMatches.map((a, index) => `<div class="search-option" id="search-option-${index}" role="option" aria-selected="false" data-search-index="${index}"><span class="code-tag">${esc(a.iata || a.icao || a.id)}</span><span><b>${esc(a.name)}</b><small>${esc([a.city, a.countryName].filter(Boolean).join(' · '))}</small></span></div>`).join('');
  results.hidden = false;
  search.setAttribute('aria-expanded', 'true');
}

function confirmSearch(index) {
  const airport = searchMatches[index];
  if (!airport) return;
  if (state.view === 'compare') {
    closeSearch();
    search.value = '';
    toggleCompare(airport);
  } else openAirport(airport, true);
}

search.addEventListener('input', updateSearch);
search.addEventListener('focus', updateSearch);
search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { closeSearch(); return; }
  if (event.key === 'Tab') { closeSearch(); return; }
  if (event.key === 'Enter' && searchMatches.length) { event.preventDefault(); confirmSearch(Math.max(0, searchIndex)); return; }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !searchMatches.length) return;
  event.preventDefault();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  searchIndex = searchIndex === -1 && step === -1 ? searchMatches.length - 1
    : (searchIndex + step + searchMatches.length) % searchMatches.length;
  for (const option of results.children) option.setAttribute('aria-selected', option.id === `search-option-${searchIndex}`);
  const selected = byId(`search-option-${searchIndex}`);
  search.setAttribute('aria-activedescendant', selected.id);
  selected.scrollIntoView({ block: 'nearest' });
});

function toggleLayers(open) {
  byId('layers-popover').hidden = !open;
  byId('layers-button').setAttribute('aria-expanded', open);
}

function downloadRanking() {
  const filtered = rank(airports.filter((a) => !state.region || a.region === state.region), state.year);
  const quoted = (text) => `"${String(text).replaceAll('"', '""')}"`;
  const rows = filtered.map((a) => [a.traffic[state.year][0], a.iata, a.icao, a.name, a.countryName, a.traffic[state.year][1], state.year].map(quoted).join(';'));
  const file = new Blob(['\ufeffporadi;IATA;ICAO;letiste;zeme;pocty_cestujicich;rok\r\n', rows.join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const anchor = Object.assign(document.createElement('a'), { href: url, download: `aeroatlas-${state.year}${state.region ? `-${state.region}` : ''}.csv` });
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.addEventListener('click', (event) => {
  const hit = event.target.closest('button, [data-search-index]');
  if (!byId('search').contains(event.target)) closeSearch();
  if (!byId('layers-popover').contains(event.target) && hit?.id !== 'layers-button') toggleLayers(false);
  if (!hit) return;
  const { dataset } = hit;
  if ('sources' in dataset) { byId('source-dialog').showModal(); return; }
  if ('reload' in dataset) { location.reload(); return; }
  if (!map) return;
  if ('searchIndex' in dataset) confirmSearch(Number(dataset.searchIndex));
  else if (dataset.view) changePage(dataset.view, !hit.closest('.navigation'));
  else if (dataset.airport) openAirport(byAirport.get(dataset.airport), true);
  else if ('closeAirport' in dataset) { state.airportId = ''; redraw(); byId('geo-map').focus({ preventScroll: true }); }
  else if (dataset.year) { state.year = Number(dataset.year); redraw(); }
  else if (dataset.mapAction === 'reset') { state.region = ''; redraw(); map.reset(); }
  else if (dataset.mapAction) map.action(dataset.mapAction);
  else if ('compareAirport' in dataset) toggleCompare(byAirport.get(dataset.compareAirport));
  else if ('focusSearch' in dataset) search.focus();
  else if ('compareMap' in dataset) { state.airportId = ''; state.region = ''; changePage('map', true); map.reset(); }
  else if ('download' in dataset) downloadRanking();
  else if ('retryRunways' in dataset) { fetchRunways(); redraw(); }
  else if (hit.id === 'layers-button') toggleLayers(byId('layers-popover').hidden);
});

document.addEventListener('change', (event) => {
  if (!map) return;
  const control = event.target;
  if ('region' in control.dataset) {
    state.region = control.value;
    redraw();
    map.reset(state.region);
  } else if (control === typeSelector) {
    state.type = control.value;
    redraw();
  } else if (control.id.startsWith('layer-')) {
    state.layers[control.id.slice(6)] = control.checked;
    redraw();
  }
});

document.addEventListener('keydown', (event) => {
  if (byId('source-dialog').open) return;
  if (event.key === '/' && !event.target.matches('input, textarea, select, [contenteditable]') && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    search.focus();
  }
  if (event.key === 'Escape' && !byId('layers-popover').hidden) {
    toggleLayers(false);
    byId('layers-button').focus();
  }
});

function sortCatalog(a, b) {
  const weights = { large: 0, medium: 1, small: 2, other: 3 };
  return Number(b.scheduled) - Number(a.scheduled) || weights[a.type] - weights[b.type] || a.id.localeCompare(b.id);
}

async function init() {
  renderIcons();
  byId('page-title').tabIndex = -1;
  search.disabled = true;
  const [snapshot, world] = await Promise.all([loadJSON('airports'), loadJSON('world')]);
  airports = snapshot.airports.map(([id, name, city, country, region, type, iata, icao, lon, lat, elevation, scheduled, website, wikipedia, traffic]) => {
    const countryName = country === 'XK' ? 'Kosovo' : formats.of(country) || snapshot.countries[country];
    const codes = [id, iata, icao].filter(Boolean).map(searchKey);
    const cityKey = searchKey(city);
    const nameKey = searchKey(name);
    const aliases = id === 'LKPR' ? 'praha vaclav havel ruzyne prag' : id === 'LOWW' ? 'viden' : '';
    return { id, name, city, countryName, region, type, iata, icao, position: [lon, lat], elevation, scheduled, website, wikipedia, traffic,
      codes, cityKey, nameKey, search: [cityKey, nameKey, searchKey(countryName), ...codes, aliases].join(' ') };
  }).sort(sortCatalog);
  byAirport = new Map(airports.map((a) => [a.id, a]));
  byId('metric-airports').textContent = integer.format(airports.length);
  byId('metric-countries').textContent = integer.format(Object.keys(snapshot.countries).length);
  byId('source-date').textContent = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(snapshot.snapshot));
  mapSelector.innerHTML = regionOptions('');
  typeSelector.innerHTML = `<option value="">Všechny kategorie</option>${Object.entries(typeOptions).filter(([id]) => airports.some((a) => a.type === id)).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}`;
  readLocation();
  search.disabled = false;
  map = makeMap(byId('geo-map'), world, openAirport, () => state.region);
  byId('working').hidden = true;
  render();
  if (currentAirport() && state.view === 'map') map.focus(currentAirport());
  if (document.fonts) document.fonts.ready.then(() => map.update({ airports: state.filtered, year: state.year, layers: state.layers,
    selected: currentAirport(), compared: comparedAirports() }));
}

init().catch((error) => {
  console.error(error);
  byId('working').hidden = true;
  byId('load-error').hidden = false;
});
