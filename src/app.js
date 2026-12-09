import { geoInterpolate } from 'd3-geo';
import { buildRoute, globe, ribbonWidth, statRadius } from './map.js';
import { byId, escapeHTML as esc, icon, inMillions, integer, searchKey } from './ui.js';

const sources = {
  ACI: ['ACI World', 'https://aci.aero/2026/07/15/worlds-busiest-airports-atlanta-holds-asia-climbs-strong-demand-while-asia-pacific-growth-reshape-the-rankings/'],
  CAA: ['UK CAA', 'https://www.caa.co.uk/data-and-analysis/uk-aviation-market/airports/uk-airport-data/uk-airport-data-2025/annual-2025/'],
  BTS: ['BTS T-100', 'https://github.com/Unison-Consulting-Inc/AirportData'],
  BITRE: ['BITRE', 'https://www.bitre.gov.au/sites/default/files/documents/Domestic-Aviation-Activity-2025.pdf'],
  ANAC: ['ANAC', 'https://www.anac.gov.br/acesso-a-informacao/dados-abertos/areas-de-atuacao/voos-e-operacoes-aereas/dados-estatisticos-do-transporte-aereo/48-dados-estatisticos-do-transporte-aereo'],
  PRG: ['Letiště Praha', 'https://www.prg.aero/navrat-k-rekordnim-cislum-prazske-letiste-ve-roce-2025-odbavilo-temer-178-milionu-cestujicich'],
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
const stage = { mode: 'flows', selected: null, routes: [], airports: [], catalog: [] };
let airports = new Map();
let network = new Map();
let measured = [];
let overview = [];
let queryResults = [];
let scene;
let onlyMeasured = false;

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

function routeValue(r) {
  return r.passengers ? `${r.source === 'BITRE' ? '≈ ' : ''}${integer.format(r.passengers)}` : 'Bez počtu';
}

function routeRow(r, origin) {
  const other = origin === r.a ? r.b : r.a;
  const names = origin ? other.city || other.name : `${r.a.city || r.a.name} · ${r.b.city || r.b.name}`;
  return `<button type="button" class="row" data-route="${r.id}" title="${esc(names)}"><code>${r.a.code} – ${r.b.code}</code><small>${esc(names)}</small><b class="${r.passengers ? '' : 'unmeasured'}">${routeValue(r)}</b></button>`;
}

function airportFacts(a) {
  const recent = a.passengers ? [a.passengers[1], 'ACI'] : a.total;
  const [total, totalSource] = recent || [];
  const measure = totalSource === 'BITRE' ? 'Vnitrostátní cestující 2025' : totalSource === 'BTS' || totalSource === 'ANAC' ? 'Cestující na úsecích 2025' : 'Cestující 2025';
  const [openingName, openingLink] = a.opening ? openingSources[a.opening[1]] || ['Wikidata', `https://www.wikidata.org/wiki/${a.opening[1]}`] : [];
  return `<dl class="facts">
    <div><dt>Země / území</dt><dd>${esc(countryNames.of(a.country) || a.country)}</dd></div>
    <div><dt>Otevření letiště</dt><dd>${a.opening ? a.opening[0] : 'Bez ověřeného údaje'}${openingLink ? `<small>${external(openingLink, openingName)}</small>` : ''}</dd></div>
    <div><dt>${measure}</dt><dd>${total ? `${totalSource === 'BITRE' ? '≈ ' : ''}${integer.format(total)}<small>${sourceLink(totalSource)}</small>` : 'Bez ověřeného údaje'}</dd></div>
    <div><dt>Nadmořská výška</dt><dd>${a.elevation == null ? '—' : `${integer.format(a.elevation)} m`}</dd></div>
  </dl><div class="compact">${external(a.website, 'Web letiště', 'chip')}${external(a.wikipedia, 'Historie a informace', 'chip')}</div>`;
}

function airportPanel(a, records) {
  const total = a.links.length;
  const count = a.links.filter((r) => r.passengers).length;
  return `<p class="kicker">Letiště${a.icao ? ` · ${a.icao}` : ''}</p><h1>${a.code}</h1><p>${esc(a.name)}</p>
    <div class="compact"><button class="chip" type="button" data-clear>Přehled světa</button></div>
    <h2>Spojení letiště</h2>
    ${total ? `<p class="sub">${integer.format(total)} v katalogu · ${integer.format(count)} s počtem cestujících za rok 2025</p>
      ${count && count < total ? `<div class="compact"><button class="chip" type="button" data-filter aria-pressed="${onlyMeasured}">${onlyMeasured ? 'Zobrazit všechna spojení' : 'Jen spojení s počtem'}</button></div>` : ''}
      <div class="row-list">${records.map((r) => routeRow(r, a)).join('')}</div>` : '<p class="empty">V použitých zdrojích zatím pro toto letiště chybí přímé spojení.</p>'}
    <h2>O letišti</h2>${airportFacts(a)}`;
}

function flowPanel(records) {
  const item = stage.selected;
  if (item?.a) return `<p class="kicker">${item.passengers ? 'Tok cestujících · 2025' : 'Přímé spojení · archiv 2014'}</p><h1>${item.a.code} – ${item.b.code}</h1><p>${esc(item.a.name)}<br>${esc(item.b.name)}</p>
    <div class="meta"><strong>${item.passengers ? `${routeValue(item)} cestujících` : 'Počet cestujících pro rok 2025 chybí'}</strong>
    <span>${item.passengers ? `Oba směry dohromady · ${sourceLink(item.source)}` : 'Doloženo v OpenFlights'}</span><span>${integer.format(Math.round(item.length))} km vzdušnou čarou</span></div>
    <div class="compact"><button class="chip" data-airport="${item.a.code}">Letiště ${item.a.code}</button><button class="chip" data-airport="${item.b.code}">Letiště ${item.b.code}</button><button class="chip" data-clear>Přehled světa</button></div>`;
  if (item?.code) return airportPanel(item, records);
  return `<p class="kicker">Letecká spojení světa</p><h1>Toky cestujících</h1><p class="sub">Vyberte letiště na globu nebo ho vyhledejte. Jeho přímá spojení se rozvinou jako paprsky a šířka žlutých stuh ukáže známé počty cestujících.</p>
    <div class="meta"><strong>${integer.format(network.size)} dvojic letišť</strong><span>${integer.format(measured.length)} s počtem cestujících za rok 2025</span></div>
    <h2>Prozkoumat letiště</h2><div class="compact">${['PRG','LHR','JFK','GRU','SYD','HND','JNB'].map((code) => `<button class="chip" data-airport="${code}">${code}</button>`).join('')}</div>
    <h2>Vybrané toky</h2><div class="row-list">${records.slice(0, 24).map((r) => routeRow(r)).join('')}</div>`;
}

function rankingPanel() {
  return `<p class="kicker">ACI World · finální údaje</p><h1>Cestující 2025</h1><p class="sub">Dvacet nejrušnějších letišť světa podle počtu cestujících. Vyberte letiště pro detail a jeho spojení.</p>
    <div class="row-list">${stage.airports.map((a) => `<button class="row stat-row" type="button" data-airport="${a.code}"><code>${a.passengers[0]}. ${a.code}</code><small>${esc(a.city || a.name)}</small><b>${inMillions(a.passengers[1])}</b><span class="strip" style="width:${100 * a.passengers[1] / stage.airports[0].passengers[1]}%" aria-hidden="true"></span></button>`).join('')}</div>`;
}

function render() {
  const { mode, selected } = stage;
  let records = [];
  if (mode === 'passengers') {
    stage.routes = [];
    stage.airports = stage.catalog.filter((a) => a.passengers).sort((a, b) => a.passengers[0] - b.passengers[0]);
  } else {
    records = selected?.code ? selected.links.filter((r) => !onlyMeasured || r.passengers) : selected?.a ? [selected] : overview;
    stage.routes = [...records].reverse().map((r) => {
      if (!r.arc) { const built = buildRoute(r.a, r.b); r.arc = built.arc; r.length = built.length; }
      return r;
    });
    stage.airports = [...new Set(stage.routes.flatMap((r) => [r.a, r.b]))];
    if (selected?.code && !stage.airports.includes(selected)) stage.airports.push(selected);
  }
  for (const button of document.querySelectorAll('.mode [data-mode]')) button.setAttribute('aria-pressed', button.dataset.mode === mode);
  panel.innerHTML = mode === 'flows' ? flowPanel(records) : rankingPanel();
  byId('legend').innerHTML = mode === 'flows' ? `<b>Cestující za rok 2025</b><div class="ribbon-key">${[1, 3, 8].map((v) => `<span><i style="height:${ribbonWidth(v * 1e6)}px"></i>${v} mil.</span>`).join('')}</div><span class="archive-key">Archivní spojení bez počtu</span><br><span class="airport-key">● Letiště</span>`
    : `<b>Cestující v roce 2025</b><br><span class="symbols">${[65, 85, 105].map((v) => {
      const d = 2 * statRadius(v * 1e6, stage.airports[0].passengers[1]);
      return `<span><i style="width:${d}px;height:${d}px"></i>${v}</span>`;
    }).join('')}<span>mil. osob</span></span>`;
  byId('map-source').textContent = `Natural Earth · OurAirports · D3 Geo / Canvas · ${mode === 'flows' ? 'Zdroje spojení' : 'ACI World'}`;
  scene.update({ ...stage });
}

function selectAirport(airport) {
  if (!airport) return;
  onlyMeasured = false;
  stage.mode = 'flows';
  stage.selected = airport;
  render();
  scene.focusAirport(airport.position);
  byId('announce').textContent = `Vybráno letiště ${airport.code}.`;
}

function pick(item) {
  if (!item) return;
  if (item.code) { selectAirport(item); return; }
  stage.mode = 'flows';
  stage.selected = item;
  render();
  scene.focus(geoInterpolate(item.a.position, item.b.position)(.5), 1.15);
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
  if (button.id === 'sources' || 'openSources' in d) { byId('source-dialog').showModal(); return; }
  if (!scene) return;
  if (d.mode || 'clear' in d) { stage.mode = d.mode || 'flows'; stage.selected = null; onlyMeasured = false; render(); scene.activate('reset'); }
  else if (d.action) scene.activate(d.action);
  else if (d.route) pick(network.get(d.route));
  else if (d.airport) selectAirport(airports.get(d.airport));
  else if ('filter' in d) { onlyMeasured = !onlyMeasured; render(); panel.querySelector('[data-filter]')?.focus(); }
  else if ('search' in d) chooseSearch(Number(d.search));
});

async function start() {
  renderIcons();
  const [world, labels, stations, archive, counts, totals] = await Promise.all(['world', 'labels', 'airports', 'routes', 'flows', 'traffic'].map(json));
  airports = new Map(stations.map(([code, name, city, icao, lon, lat, passengers, country, elevation, website, wikipedia, opening]) => [code,
    { code, name, city, icao, position: [lon, lat], passengers, country, elevation, website, wikipedia, opening, total: totals[code], links: [], search: searchKey(`${name} ${city} ${countryNames.of(country) || country}`) }]));
  for (const [a, b, passengers, source] of counts) {
    const id = pairId(a, b);
    network.set(id, { id, a: airports.get(a), b: airports.get(b), passengers, source });
  }
  measured = [...network.values()];
  if (measured.some((r) => r.source === 'ANAC')) byId('additional-flow-sources').innerHTML = ` · ${sourceLink('ANAC')}`;
  for (const [a, b, carriers] of archive) {
    const id = pairId(a, b);
    if (!network.has(id)) network.set(id, { id, a: airports.get(a), b: airports.get(b), carriers });
  }
  for (const route of network.values()) { route.a.links.push(route); route.b.links.push(route); }
  stage.catalog = [...airports.values()];
  for (const a of stage.catalog) a.links.sort((x, y) => (y.passengers || 0) - (x.passengers || 0) || (y.carriers || 0) - (x.carriers || 0));
  overview = Object.entries({ CAA: 12, BTS: 18, ANAC: 10, BITRE: 10 }).flatMap(([source, limit]) =>
    measured.filter((r) => r.source === source).slice(0, limit)).sort((a, b) => b.passengers - a.passengers);
  const mapLabels = labels.map(([code, name, lon, lat, rank]) => ({ name: code === 'XK' ? 'Kosovo' : code.length === 2 ? countryNames.of(code) || name : name, position: [lon, lat], rank }));
  scene = globe(byId('globe'), world, mapLabels, pick);
  const initial = airports.get(new URLSearchParams(location.search).get('airport')?.toUpperCase());
  if (initial) selectAirport(initial);
  else render();
}

start().catch((error) => {
  console.error(error);
  panel.innerHTML = '<p class="status-error" role="alert">Globus se nepodařilo načíst. <a href="./">Obnovit stránku</a></p>';
});
