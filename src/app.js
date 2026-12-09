import { buildRoute, distance, globe } from './map.js';
import { byId, escapeHTML as esc, icon, integer, searchKey } from './ui.js';

const sources = {
  ACI: ['ACI World', 'https://aci.aero/2026/07/15/worlds-busiest-airports-atlanta-holds-asia-climbs-strong-demand-while-asia-pacific-growth-reshape-the-rankings/'],
  CAA: ['UK CAA', 'https://www.caa.co.uk/data-and-analysis/uk-aviation-market/airports/uk-airport-data/uk-airport-data-2025/annual-2025/'],
  BTS: ['BTS T-100', 'https://github.com/Unison-Consulting-Inc/AirportData'],
  BITRE: ['BITRE', 'https://www.bitre.gov.au/sites/default/files/documents/Domestic-Aviation-Activity-2025.pdf'],
  ANAC: ['ANAC', 'https://www.anac.gov.br/acesso-a-informacao/dados-abertos/areas-de-atuacao/voos-e-operacoes-aereas/dados-estatisticos-do-transporte-aereo/48-dados-estatisticos-do-transporte-aereo'],
  PRG: ['Letiště Praha', 'https://www.prg.aero/navrat-k-rekordnim-cislum-prazske-letiste-ve-roce-2025-odbavilo-temer-178-milionu-cestujicich'],
  EUROSTAT: ['Eurostat', 'https://ec.europa.eu/eurostat/databrowser/view/avia_paoa/default/table'],
  STATCAN: ['Statistics Canada', 'https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=2310025301'],
  CAAC: ['CAAC', 'https://www.caac.gov.cn/PHONE/XXGK_17/XXGK/TJSJ/202602/t20260226_230119.html'],
  MLIT: ['Japonské ministerstvo dopravy', 'https://www.mlit.go.jp/koku/15_bf_000185.html'],
  OPENFLIGHTS: ['OpenFlights', 'https://openflights.org/data.php'],
};
const countryNames = new Intl.DisplayNames(['cs'], { type: 'region' });
const openingSources = {
  PRG: ['Letiště Praha', 'https://www.prg.aero/historie-letiste-vaclava-havla-praha'],
  JFK: ['Port Authority', 'https://www.panynj.gov/content/dam/airports/statistics/statistics-general-info/annual-atr/ATR_2024.pdf#page=7'],
  SYD: ['Parlament Nového Jižního Walesu', 'https://www.parliament.nsw.gov.au/researchpapers/Documents/options-for-sydneys-second-airport/04-01.pdf#page=7'],
  HND: ['Tokijská metropolitní správa', 'https://www.toshiseibi.metro.tokyo.lg.jp/documents/d/toshiseibi/pdf_keikaku_chousa_singikai_pdf_tokyotoshizukuri_en_4_02#page=1'],
};
const pairId = (a, b) => [a, b].sort().join('-');
const panel = byId('panel');
const search = byId('search');
const results = byId('results');
const stage = { selected: null, activeRoute: null, routes: [], airports: [], catalog: [] };
let airports = new Map();
const network = new Map();
let queryResults = [];
let scene;

async function json(name) {
  const response = await fetch(`./data/${name}.json`, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function renderIcons() {
  for (const placeholder of document.querySelectorAll('i[data-icon]:empty')) placeholder.innerHTML = icon(placeholder.dataset.icon);
}

function external(url, text, className = '') {
  if (!url) return '';
  return `<a class="${className}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
}

function sourceLink(key) {
  return external(sources[key][1], sources[key][0]);
}

function destination(route, origin) {
  return route.a === origin ? route.b : route.a;
}

function routeRow(route, origin) {
  const airport = destination(route, origin);
  return `<button type="button" class="row" data-route="${route.id}" aria-pressed="${route === stage.activeRoute}" title="${esc(airport.name)}"><code>${airport.code}</code><small>${esc(airport.city || airport.name)}</small><b>${integer.format(Math.round(route.length))} km</b></button>`;
}

function airportFacts(a) {
  const recent = a.passengers ? [a.passengers[1], 'ACI'] : a.total;
  const [total, totalSource] = recent || [];
  const measure = totalSource === 'BITRE' ? 'Vnitrostátní cestující 2025' : totalSource === 'BTS' || totalSource === 'ANAC' ? 'Cestující na úsecích 2025' : 'Cestující 2025';
  const [openingName, openingLink] = a.opening ? openingSources[a.opening[1]] || ['Wikidata', `https://www.wikidata.org/wiki/${a.opening[1]}`] : [];
  return `<dl class="facts airport-facts">
    <div class="passenger-stat"><dt>${measure}</dt><dd>${total ? `${totalSource === 'BITRE' ? '≈ ' : ''}${integer.format(total)}<small>${sourceLink(totalSource)}</small>` : 'Údaj není dostupný'}</dd></div>
    ${a.opening ? `<div><dt>Otevřeno</dt><dd>${a.opening[0]}<small>${external(openingLink, openingName)}</small></dd></div>` : ''}
    ${a.elevation == null ? '' : `<div><dt>Nadm. výška</dt><dd>${integer.format(a.elevation)} m</dd></div>`}
  </dl>${a.website || a.wikipedia ? `<div class="airport-links">${external(a.website, 'Web letiště')}${external(a.wikipedia, 'Historie a informace')}</div>` : ''}`;
}

function airportSummary(airport) {
  if (airport.code === 'PRG') return 'Hlavní mezinárodní letiště Česka leží v pražské Ruzyni. Odtud vedou přímá spojení po Evropě i na další kontinenty.';
  const region = countryNames.of(airport.country) || airport.country;
  const area = airport.city && airport.city !== airport.name ? `${airport.city} · ${region}` : region;
  const regions = new Set(airport.links.map((route) => destination(route, airport).country));
  const connect = regions.size ? ` Katalog eviduje spojení do ${integer.format(regions.size)} zemí a území.` : '';
  return `Letiště obsluhuje oblast ${area}.${connect}`;
}

function routeDetail(route, airport) {
  if (!route) return '';
  const target = destination(route, airport);
  return `<div class="meta route-detail"><strong>${airport.code} – ${target.code} · ${integer.format(Math.round(route.length))} km</strong><span>${esc(target.name)}</span><span>${route.source === 'OPENFLIGHTS' ? 'Archivní spojení · ' : 'Spojení vykázané v roce 2025 · '}${sourceLink(route.source)}</span><button class="chip" type="button" data-airport="${target.code}">Otevřít letiště ${target.code}</button></div>`;
}

function renderAirport() {
  const airport = stage.selected;
  panel.innerHTML = `<p class="kicker">Letiště${airport.icao ? ` · ${airport.icao}` : ''}</p><h1>${airport.code}</h1><p class="airport-name">${esc(airport.name)}</p>
    <p class="sub airport-summary">${esc(airportSummary(airport))}</p>${airportFacts(airport)}
    <div class="links-heading"><h2>Přímá spojení</h2><span>${integer.format(airport.links.length)} v katalogu</span></div>
    <div id="selected-route" aria-live="polite"></div>
    ${airport.links.length ? `<div class="row-list">${airport.links.map((route) => routeRow(route, airport)).join('')}</div>` : '<p class="empty">V použitých zdrojích zatím pro toto letiště chybí přímé spojení.</p>'}`;
}

function selectAirport(airport, move = true) {
  if (!airport) return;
  stage.selected = airport;
  stage.activeRoute = null;
  stage.routes = airport.links;
  for (const route of stage.routes) route.arc ??= buildRoute(route.a, route.b).arc;
  stage.airports = [airport, ...stage.routes.map((route) => destination(route, airport))];
  renderAirport();
  scene.update({ ...stage });
  if (move) {
    scene.focusAirport(airport.position);
    const url = new URL(location.href);
    url.searchParams.set('airport', airport.code);
    history.replaceState(null, '', url);
  }
  byId('announce').textContent = `Vybráno letiště ${airport.code}.`;
}

function pick(item) {
  if (!item) return;
  if (item.code) { selectAirport(item); return; }
  stage.activeRoute = stage.activeRoute === item ? null : item;
  byId('selected-route').innerHTML = routeDetail(stage.activeRoute, stage.selected);
  for (const button of panel.querySelectorAll('[data-route]')) button.setAttribute('aria-pressed', button.dataset.route === stage.activeRoute?.id);
  scene.update({ ...stage });
}

function searchResults() {
  const term = searchKey(search.value.trim());
  queryResults = !term ? [] : stage.catalog.map((a) => [a, searchKey(a.code) === term || searchKey(a.icao) === term || a.code === 'PRG' && ['praha','ruzyne'].includes(term) ? 0
    : searchKey(a.code).startsWith(term) ? 1 : a.search.includes(term) ? 2 : 3])
    .filter(([, weight]) => weight < 3).sort((a, b) => a[1] - b[1]).slice(0, 9).map(([a]) => a);
  results.hidden = !term;
  results.innerHTML = queryResults.length ? queryResults.map((a, index) => `<button type="button" data-search="${index}"><strong>${a.code}</strong><span>${esc(a.name)}</span></button>`).join('') : '<p>Žádný odpovídající výsledek.</p>';
}

function chooseSearch(index) {
  const airport = queryResults[index];
  if (!airport) return;
  results.hidden = true;
  search.value = '';
  selectAirport(airport);
}

search.addEventListener('input', searchResults);
search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') results.hidden = true;
  if (event.key === 'ArrowDown' && !results.hidden) { event.preventDefault(); results.querySelector('button')?.focus(); }
  if (event.key === 'Enter' && !results.hidden) { event.preventDefault(); chooseSearch(0); }
});
search.form.addEventListener('submit', (event) => { event.preventDefault(); if (!results.hidden) chooseSearch(0); });
document.addEventListener('click', (event) => {
  if (!search.form.contains(event.target)) results.hidden = true;
  const button = event.target.closest('button');
  if (!button) return;
  const d = button.dataset;
  if (button.id === 'sources') { byId('source-dialog').showModal(); return; }
  if (!scene) return;
  if (d.action) scene.activate(d.action);
  else if (d.route) pick(network.get(d.route));
  else if (d.airport) selectAirport(airports.get(d.airport));
  else if ('search' in d) chooseSearch(Number(d.search));
});

async function start() {
  renderIcons();
  const [world, labels, stations, archive, reported, totals] = await Promise.all(['world', 'labels', 'airports', 'routes', 'reported-routes', 'traffic'].map(json));
  airports = new Map(stations.map(([code, name, city, icao, lon, lat, passengers, country, elevation, website, wikipedia, opening]) => [code,
    { code, name, city, icao, position: [lon, lat], passengers, country, elevation, website, wikipedia, opening, total: totals[code], links: [], search: searchKey(`${name} ${city} ${countryNames.of(country) || country}`) }]));
  for (const [a, b, source] of reported) {
    const id = pairId(a, b);
    network.set(id, { id, a: airports.get(a), b: airports.get(b), source });
  }
  for (const [a, b] of archive) {
    const id = pairId(a, b);
    if (!network.has(id)) network.set(id, { id, a: airports.get(a), b: airports.get(b), source: 'OPENFLIGHTS' });
  }
  for (const route of network.values()) {
    route.length = distance(route.a.position, route.b.position);
    route.a.links.push(route); route.b.links.push(route);
  }
  stage.catalog = [...airports.values()];
  for (const a of stage.catalog) a.links.sort((x, y) => Number(x.source === 'OPENFLIGHTS') - Number(y.source === 'OPENFLIGHTS') || destination(x, a).code.localeCompare(destination(y, a).code));
  const mapLabels = labels.map(([code, name, lon, lat, rank]) => ({ name: code === 'XK' ? 'Kosovo' : code.length === 2 ? countryNames.of(code) || name : name, position: [lon, lat], rank }));
  const initial = airports.get(new URLSearchParams(location.search).get('airport')?.toUpperCase()) || airports.get('PRG');
  scene = globe(byId('globe'), world, mapLabels, pick, initial.position);
  selectAirport(initial, false);
}

start().catch((error) => {
  console.error(error);
  panel.innerHTML = '<p class="status-error" role="alert">Globus se nepodařilo načíst. <a href="./">Obnovit stránku</a></p>';
});
