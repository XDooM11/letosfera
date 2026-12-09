import { geoInterpolate } from 'd3-geo';
import { buildRoute, globe, ribbonWidth, statRadius } from './map.js';
import { byId, escapeHTML as esc, icon, inMillions, integer, searchKey } from './ui.js';

const snapshotURL = 'https://raw.githubusercontent.com/XDooM11/aeroatlas-acart/flight-snapshots/flights.json';
const panel = byId('panel');
const search = byId('search');
const results = byId('results');
const dateFormat = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Prague' });
const modes = { flows: 'Toky cestujících', routes: 'Trasy', flights: 'Letadla', passengers: 'Cestující', cargo: 'Náklad' };
const stage = { routes: [], flights: [], airports: [], catalog: [], mode: 'flows', selected: null };
let airports = new Map();
let routes = [];
let flows = [];
let flightRegion = '';
let observations;
let scene;
let queryResults = [];

async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function renderIcons() {
  for (const placeholder of document.querySelectorAll('i[data-icon]:empty')) placeholder.innerHTML = icon(placeholder.dataset.icon);
}

function validReadings(data) {
  return data && Number.isFinite(Date.parse(data.observedAt)) && Array.isArray(data.coverage) && Array.isArray(data.flights);
}

function setObservations(data) {
  if (!validReadings(data) || (observations && Date.parse(observations.observedAt) >= Date.parse(data.observedAt))) return;
  const previous = stage.selected;
  observations = data;
  stage.flights = data.flights.map(([code, model, lon, lat, altitude, speed, track, region], i) => ({
    id: `flight-${i}`, code, model, position: [lon, lat], altitude, speed, track, region, kind: 'flight',
  }));
  if (previous?.kind === 'flight') stage.selected = stage.flights.find((a) => a.code === previous.code) || null;
  if (stage.mode === 'flights') render();
}

async function updateObservations() {
  try { setObservations(await json(`${snapshotURL}?window=${Math.floor(Date.now() / 120000)}`)); }
  catch { /* The bundled observations still carry their original timestamp. */ }
}

function formatValue(value, unit) {
  return value == null ? '—' : `${integer.format(value)} ${unit}`;
}

function trafficRows(a) {
  return `<dl class="facts"><div><dt>Cestující 2025</dt><dd>${a.passengers ? integer.format(a.passengers[1]) : 'Mimo Top 20'}</dd></div><div><dt>Náklad 2025</dt><dd>${a.cargo ? formatValue(a.cargo[1], 't') : 'Mimo Top 20'}</dd></div></dl>`;
}

function routeRow(route) {
  return `<button type="button" class="row" data-route="${route.id}"><code>${esc(route.a.code)} – ${esc(route.b.code)}</code><small>${esc(route.a.city || route.a.name)} · ${esc(route.b.city || route.b.name)}</small><b>${route.passengers ? integer.format(route.passengers) : formatValue(Math.round(route.length), 'km')}</b></button>`;
}

function flowPanel() {
  const a = stage.selected;
  if (a?.passengers && a.arc) return `<p class="kicker">Tok cestujících · 2025</p><h1>${a.a.code} – ${a.b.code}</h1><p>${esc(a.a.name)}<br>${esc(a.b.name)}</p><div class="meta"><strong>${integer.format(a.passengers)} cestujících</strong><span>Oba směry dohromady · ${formatValue(Math.round(a.length), 'km')}</span></div><div class="compact"><button class="chip" data-airport="${a.a.code}">${a.a.code}</button><button class="chip" data-airport="${a.b.code}">${a.b.code}</button><button class="chip" data-clear>Zpět na toky</button></div>`;
  const items = a ? flows.filter((route) => route.a === a || route.b === a) : stage.routes;
  return `<p class="kicker">Mezinárodní doprava z/do Spojeného království</p><h1>${a ? esc(a.code) : 'Toky cestujících'}</h1>
    <p class="sub">${a ? esc(a.name) : 'Šířka stuhy odpovídá počtu cestujících v obou směrech v roce 2025.'}</p>
    ${a ? `<div class="compact"><button class="chip" data-clear>Všechny toky</button><button class="chip" data-nearby="${a.code}">Letadla v okolí</button></div>` : `<div class="meta"><strong>${flows.length} doložených dvojic letišť</strong><span>Na globu je ${stage.routes.length} největších toků. Kliknutím na letiště zobrazíte jeho doložené toky.</span></div>`}
    ${items.length ? `<h2>${a ? 'Doložené toky' : 'Největší toky'}</h2><div class="row-list">${items.map(routeRow).join('')}</div>` : '<p class="empty">Toto letiště nemá ve zpracovaném výběru údaje o toku cestujících.</p>'}
    ${a ? trafficRows(a) : ''}`;
}

function routePanel() {
  const a = stage.selected;
  if (a?.arc) return `<p class="kicker">Archivní přímé spojení</p><h1>${esc(a.a.code)} – ${esc(a.b.code)}</h1>
    <p>${esc(a.a.name)}<br>${esc(a.b.name)}</p><div class="meta"><strong>${formatValue(Math.round(a.length), 'km')}</strong> Nejkratší vzdálenost na kouli</div>
    <p class="sub">Spojení zaznamenané v databázi OpenFlights. Aktuální provoz na trase se může lišit.</p>
    <div class="compact"><button class="chip" data-airport="${a.a.code}">${a.a.code}</button><button class="chip" data-airport="${a.b.code}">${a.b.code}</button></div><button class="chip" data-clear>Zpět na trasy</button>`;
  if (a?.kind === 'airport') {
    const connected = routes.filter((r) => r.a === a || r.b === a).toSorted((x, y) => y.length - x.length);
    return `<p class="kicker">Letiště · ${esc(a.icao || a.code)}</p><h1>${esc(a.code)}</h1><p>${esc(a.name)}</p>${trafficRows(a)}
      <button class="primary" data-nearby="${a.code}">${icon('plane')} Letadla v okolí</button><h2>Spojení ve výběru</h2>
      ${connected.length ? `<div class="row-list">${connected.map(routeRow).join('')}</div>` : '<p class="empty">Toto letiště nemá ve výběru archivních spojení žádnou trasu.</p>'}
      <div class="compact"><button class="chip" data-clear>Zpět na trasy</button></div>`;
  }
  const examples = ['JFK-LHR', 'DXB-SYD', 'CDG-GRU', 'LAX-NRT', 'HKG-LHR', 'JNB-LHR']
    .map((id) => routes.find((r) => r.id === id)).filter(Boolean);
  return `<div class="panel-heading"><p class="kicker">Přímá letecká spojení</p><span class="side-icon">${icon('plane')}</span></div>
    <h1>Letecké trasy</h1><p class="sub">Prozkoumejte spojení mezi letišti a jejich vzdálenost na zeměkouli.</p>
    <div class="meta"><strong>${routes.length} vybraných spojení</strong><span>Archivní síť OpenFlights · 2014</span></div>
    <h2>Oblasti</h2><div class="compact"><button class="chip" data-region="-22,31">Atlantik</button><button class="chip" data-region="-164,35">Pacifik</button><button class="chip" data-region="18,46">Evropa</button><button class="chip" data-region="108,20">Asie</button></div>
    <h2>Vybrané trasy</h2><div class="row-list">${(examples.length >= 5 ? examples : [...examples, ...routes.filter((r) => !examples.includes(r) && r.length > 7500).slice(0, 6 - examples.length)]).map(routeRow).join('')}</div>
    <button class="primary" data-mode="flights">${icon('plane')} Zobrazit letadla</button>`;
}

function flightPanel() {
  const a = stage.selected;
  const age = observations ? Math.max(0, (Date.now() - Date.parse(observations.observedAt)) / 60000) : Infinity;
  const stamp = observations ? `<div class="meta"><strong>${age < 75 ? 'Poslední snímek' : 'Archivní snímek'} · ${dateFormat.format(new Date(observations.observedAt))}</strong><span>adsb.lol · ${observations.coverage.length} vzorkovaných oblastí</span></div>` : '';
  if (a?.kind === 'flight') return `<p class="kicker">Pozorované letadlo</p><h1>${esc(a.code)}</h1><p class="sub">${esc(a.model || 'Typ nezjištěn')} · ${esc(a.region)}</p>${stamp}
    <dl class="facts"><div><dt>Barometrická výška</dt><dd>${formatValue(a.altitude, 'm')}</dd></div><div><dt>Rychlost vůči zemi</dt><dd>${formatValue(a.speed, 'km/h')}</dd></div><div><dt>Směr letu</dt><dd>${a.track == null ? '—' : `${integer.format(a.track)}°`}</dd></div></dl><button class="chip" data-clear>Zpět na pozorování</button>`;
  const items = a?.kind === 'cluster' ? a.members : a?.kind === 'airport' ? stage.flights.map((f) => [f, geoInterpolate(a.position, f.position).distance])
    .filter(([, d]) => d * 6371 <= 450).sort((x, y) => x[1] - y[1]).map(([f]) => f) : flightRegion ? stage.flights.filter((f) => f.region === flightRegion) : stage.flights.slice(0, 30);
  const scope = a?.kind === 'cluster' ? 'v tomto shluku' : a ? 'do 450 km od letiště' : flightRegion ? 've vybrané oblasti' : 'v celém snímku';
  return `<p class="kicker">Polohy ze sítě ADS-B</p><h1>${a?.kind === 'cluster' ? 'Letadla ve shluku' : a ? `Okolí ${esc(a.code)}` : 'Letadla ve vzduchu'}</h1>${stamp}
    ${observations ? `<label class="flight-area">Oblast <select id="flight-region"><option value="">Všechny oblasti</option>${observations.coverage.map((name) => `<option ${name === flightRegion ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>` : ''}
    <p class="sub">${observations ? `${integer.format(a || flightRegion ? items.length : stage.flights.length)} pozorovaných letadel ${scope}.` : 'Snímek zatím není k dispozici.'} Pokrytí závisí na přijímačích. Číslo na globu značí shluk letadel.</p>
    ${items.length ? `<h2>Volací znaky</h2><div class="row-list">${items.map((f) => `<button class="row" type="button" data-flight="${f.id}"><code>${esc(f.code)}</code><small>${esc(f.region)}</small><b>${esc(f.model)}</b></button>`).join('')}</div>` : '<p class="empty">V této oblasti snímek neobsahuje žádné letadlo.</p>'}
    <div class="compact">${a ? '<button class="chip" data-clear>Všechny oblasti</button>' : ''}<a class="chip" href="https://www.adsb.lol/" target="_blank" rel="noopener noreferrer">Živá mapa adsb.lol ${icon('link')}</a></div>`;
}

function statisticsPanel() {
  const key = stage.mode;
  const first = stage.airports[0][key][1];
  return `<p class="kicker">ACI World · finální údaje</p><h1>${modes[key]} 2025</h1><p class="sub">20 letišť podle ${key === 'cargo' ? 'hmotnosti nákladu a pošty' : 'počtu odbavených cestujících'}.</p>
    ${stage.selected?.[key] ? `<div class="meta"><strong>${esc(stage.selected.code)} · ${esc(stage.selected.city || stage.selected.name)}</strong><span>${formatValue(stage.selected[key][1], key === 'cargo' ? 't' : 'cestujících')} · ${stage.selected[key][0]}. místo</span></div>` : ''}
    <h2>Světový žebříček</h2><div class="row-list">${stage.airports.map((a) => `<button class="row stat-row" type="button" data-stat="${a.code}"><code>${a[key][0]}. ${esc(a.code)}</code><small>${esc(a.city || a.name)}</small><b>${key === 'cargo' ? `${inMillions(a[key][1])} t` : inMillions(a[key][1])}</b><span class="strip" style="width:${100 * a[key][1] / first}%" aria-hidden="true"></span></button>`).join('')}</div>`;
}

function render() {
  const { mode, selected } = stage;
  const stat = mode === 'passengers' || mode === 'cargo';
  if (stat) stage.airports = [...airports.values()].filter((a) => a[mode]).sort((a, b) => a[mode][0] - b[mode][0]);
  else {
    stage.routes = mode === 'flows' ? selected?.kind === 'airport' ? flows.filter((r) => r.a === selected || r.b === selected) : flows.slice(0, 42) : routes;
    stage.airports = mode === 'flights' ? [] : [...new Set(stage.routes.flatMap((r) => [r.a, r.b]))];
  }
  if (selected?.kind === 'airport' && !stage.airports.includes(selected)) stage.airports.push(selected);
  for (const button of document.querySelectorAll('.mode [data-mode]')) button.setAttribute('aria-pressed', button.dataset.mode === mode);
  panel.innerHTML = mode === 'flows' ? flowPanel() : mode === 'routes' ? routePanel() : mode === 'flights' ? flightPanel() : statisticsPanel();
  byId('legend').innerHTML = mode === 'flows' ? `<b>Cestující za rok 2025</b><div class="ribbon-key">${[.5, 1, 3].map((v) => `<span><i style="height:${ribbonWidth(v * 1e6)}px"></i>${v.toLocaleString('cs-CZ')} mil.</span>`).join('')}</div><span class="airport-key">● Letiště</span>` : stat ? `<b>${modes[mode]} v roce 2025</b><br><span class="symbols">${(mode === 'cargo' ? [1, 3, 5] : [65, 85, 105]).map((v) => {
    const d = 2 * statRadius(v * 1e6, stage.airports[0][mode][1]);
    return `<span><i style="width:${d}px;height:${d}px"></i>${v}</span>`;
  }).join('')}<span>${mode === 'cargo' ? 'mil. t' : 'mil. osob'}</span></span>` : mode === 'routes'
    ? '<span class="swatch"></span><b>Přímé spojení</b><br><span class="airport-key">● Letiště</span>' : `<b>✈ Letadlo · ⑤ shluk</b>${observations ? ` · ${dateFormat.format(new Date(observations.observedAt))}` : ''}`;
  byId('map-source').textContent = `Natural Earth · OurAirports · D3 Geo / Canvas · ${mode === 'flows' ? 'UK CAA' : mode === 'routes' ? 'OpenFlights' : mode === 'flights' ? 'adsb.lol' : 'ACI World'}`;
  scene.update({ ...stage });
}

function activate(mode, selected = null, position, scale) {
  stage.mode = mode;
  stage.selected = selected;
  render();
  if (position) scene.focus(position, scale);
}

function pick(item) {
  if (!item) return;
  if (item.arc) activate(item.passengers ? 'flows' : 'routes', item, geoInterpolate(item.a.position, item.b.position)(.5), 1.03);
  else if (item.kind === 'flight') activate('flights', item, item.position, 1.55);
  else if (item.kind === 'cluster') activate('flights', item, item.position, 2.8);
  else activate(stage.mode, item, item.position, 1.45);
}

function searchResults() {
  const term = searchKey(search.value.trim());
  queryResults = !term ? [] : [...stage.flights, ...airports.values()]
    .map((a) => [a, searchKey(a.code) === term || a.code === 'PRG' && ['praha','ruzyne'].includes(term) ? 0
      : searchKey(a.code).startsWith(term) ? 1
      : a.kind === 'airport' && searchKey(`${a.name} ${a.city} ${a.icao}`).includes(term) ? 2 : 3])
    .filter(([, weight]) => weight < 3).sort((a, b) => a[1] - b[1]).slice(0, 9).map(([a]) => a);
  results.hidden = !term;
  results.innerHTML = queryResults.length ? queryResults.map((a, index) => `<button type="button" data-search="${index}"><strong>${esc(a.code)}</strong><span>${esc(a.name || `${a.model} · ${a.region}`)}</span></button>`).join('') : '<p>Žádný odpovídající výsledek.</p>';
}

function chooseSearch(index) {
  const item = queryResults[index];
  if (!item) return;
  results.hidden = true;
  search.value = '';
  if (item.kind === 'airport') activate(stage.mode, item, item.position, 1.45);
  else pick(item);
  byId('announce').textContent = `Vybráno ${item.code}.`;
}

search.addEventListener('input', searchResults);
search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') results.hidden = true;
  if (event.key === 'ArrowDown' && !results.hidden) { event.preventDefault(); results.querySelector('button')?.focus(); }
  if (event.key === 'Enter' && !results.hidden) { event.preventDefault(); chooseSearch(0); }
});
search.form.addEventListener('submit', (event) => { event.preventDefault(); if (!results.hidden) chooseSearch(0); });
panel.addEventListener('change', (event) => {
  if (event.target.id !== 'flight-region') return;
  flightRegion = event.target.value;
  const representative = stage.flights.find((f) => f.region === flightRegion);
  activate('flights', null, representative?.position || [-19, 27], representative ? 2 : 1);
  byId('flight-region')?.focus();
});
document.addEventListener('click', (event) => {
  if (!search.form.contains(event.target)) results.hidden = true;
  const button = event.target.closest('button');
  if (!button) return;
  const d = button.dataset;
  if (button.id === 'sources' || 'openSources' in d) { byId('source-dialog').showModal(); return; }
  if (!scene) return;
  if (d.mode) { if (d.mode === 'flights') flightRegion = ''; activate(d.mode, null, d.mode === 'flights' ? [-19, 27] : undefined, 1); }
  else if (d.action) scene.activate(d.action);
  else if (d.region) scene.focus(d.region.split(',').map(Number), 1.1);
  else if (d.route) pick((stage.mode === 'flows' ? flows : routes).find((r) => r.id === d.route));
  else if (d.flight) pick(stage.flights.find((a) => a.id === d.flight));
  else if (d.stat) pick(airports.get(d.stat));
  else if (d.airport) { const a = airports.get(d.airport); activate(stage.mode, a, a.position, 1.45); }
  else if (d.nearby) { const a = airports.get(d.nearby); activate('flights', a, a.position, 1.5); }
  else if ('clear' in d) { flightRegion = ''; activate(stage.mode); }
  else if ('search' in d) chooseSearch(Number(d.search));
});

async function start() {
  renderIcons();
  const [world, stations, links, counts] = await Promise.all(['world', 'airports', 'routes', 'flows'].map((file) => json(`./data/${file}.json`)));
  airports = new Map(stations.map(([code, name, city, icao, lon, lat, passengers, cargo]) => [code,
    { code, name, city, icao, position: [lon, lat], passengers, cargo, kind: 'airport' }]));
  routes = links.map(([a, b]) => buildRoute(airports.get(a), airports.get(b)));
  flows = counts.map(([a, b, passengers]) => ({ ...buildRoute(airports.get(a), airports.get(b)), passengers }));
  stage.catalog = [...airports.values()];
  scene = globe(byId('globe'), world, pick);
  render();
  const seed = await json('./data/flights.json').catch(() => null);
  setObservations(seed);
  updateObservations();
  setInterval(updateObservations, 120000);
}

start().catch((error) => {
  console.error(error);
  panel.innerHTML = '<p class="status-error" role="alert">Globus se nepodařilo načíst. <a href="./">Obnovit stránku</a></p>';
});
