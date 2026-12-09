import { colors, geodesic } from './map.js';
import { decimal, escapeHTML as esc, icon, inMillions, integer, radius, regions, typeNames, yearSwitch, years } from './ui.js';

const code = (a) => a.iata || a.icao || a.id;
const value = (a, year) => a.traffic[year]?.[1];
const localized = (n, suffix = '') => n == null ? '—' : `${integer.format(n)}${suffix}`;

function progress(passengers, year) {
  return `<span class="progress" aria-hidden="true"><span style="width:${100 * passengers / 110e6}%;--series:${colors[year]}"></span></span>`;
}

export function legend(state) {
  const { year, layers, compared } = state;
  return `${layers.traffic ? `<strong><span style="color:${colors[year]}">●</span> Cestující ${year}</strong>
    <div class="legend-scale" style="--series:${colors[year]}">${[40, 70, 105].map((n) => {
      const diameter = 2 * radius(n * 1e6);
      return `<span><i style="--diameter:${diameter}px"></i><b>${n}</b></span>`;
    }).join('')}<small>mil.</small></div>` : ''}
    ${layers.airports ? '<div class="legend-catalog"><span><i class="catalog-mark filled"></i>Pravidelná doprava</span><span><i class="catalog-mark"></i>Ostatní letiště</span></div>' : ''}
    ${compared.length === 2 ? '<div class="legend-route"><i></i> Vzdušná vzdálenost</div>' : ''}`;
}

export function shortlist(airports, year, n) {
  const sum = airports.reduce((total, a) => total + value(a, year), 0);
  return `<section class="card shortlist">
    <div class="side-head"><div><p class="eyebrow">OSOBNÍ DOPRAVA</p><h2>Nejrušnější letiště</h2></div><i class="side-icon" data-icon="bars"></i></div>
    <div class="side-selection">${yearSwitch(year)}<span>Top ${n} světa</span></div>
    ${airports.length ? `<ol class="rank-list">${airports.slice(0, 6).map((a) => `<li><button type="button" data-airport="${esc(a.id)}">
      <span class="rank-no">${String(a.traffic[year][0]).padStart(2, '0')}</span><span class="rank-body"><span class="rank-main"><b>${esc(code(a))}</b><span>${esc(a.city || a.countryName)}</span></span>${progress(value(a, year), year)}</span><span class="rank-value">${inMillions(value(a, year))}</span>
    </button></li>`).join('')}</ol>` : '<p class="empty-note">V této oblasti nejsou žádná letiště z vybraného žebříčku.</p>'}
    <button class="button full" type="button" data-view="ranking">Celý žebříček ${icon('bars')}</button>
    ${airports.length ? `<div class="side-total"><span class="total-icon">${icon('plane')}</span><div><b>${sum >= 1e9 ? `${decimal.format(sum / 1e9)} mld.` : inMillions(sum)}</b><span>cestujících v tomto výběru</span></div></div>` : ''}
  </section>`;
}

function runwayPlan(a, available) {
  const lines = available.filter((r) => r[4] && r[5]);
  if (!lines.length) return '';
  const wrap = (lon) => (lon - a.position[0] + 540) % 360 - 180;
  const drawAt = ([lon, lat]) => [wrap(lon) * Math.cos(a.position[1] * Math.PI / 180), a.position[1] - lat];
  const paths = lines.map((r) => [drawAt(r[4]), drawAt(r[5])]);
  const x = paths.flat().map((p) => p[0]);
  const y = paths.flat().map((p) => p[1]);
  const centerX = (Math.max(...x) + Math.min(...x)) / 2;
  const centerY = (Math.max(...y) + Math.min(...y)) / 2;
  const scale = Math.min(205 / Math.max(Math.max(...x) - Math.min(...x), 1e-8), 90 / Math.max(Math.max(...y) - Math.min(...y), 1e-8));
  const display = ([lon, lat]) => `${(135 + (lon - centerX) * scale).toFixed(2)},${(58 + (lat - centerY) * scale).toFixed(2)}`;
  const geometry = paths.map(([a, b]) => `<path d="M${display(a)} L${display(b)}"/>`).join('');
  return `<div class="runway-plan"><svg viewBox="0 0 270 116" role="img" aria-label="Schéma evidovaných drah, sever nahoře">
      <g fill="none" stroke-linecap="square"><g stroke="#284f55" stroke-width="6">${geometry}</g><g stroke="#9ee5d8" stroke-width="2">${geometry}</g></g>
      <path d="M249 33V17l-4 5m4-5 4 5" fill="none" stroke="#9eb4c3" stroke-width="1"/><text x="245" y="46" fill="#9eb4c3" font-family="IBM Plex Mono, monospace" font-size="9">S</text></svg><span>SCHÉMA DRAH</span></div>`;
}

export function detail(a, state, runways, isLoading) {
  const passenger = value(a, state.year);
  const other = value(a, state.year === 2025 ? 2012 : 2025);
  const change = passenger && other ? 100 * (value(a, 2025) / value(a, 2012) - 1) : null;
  const longest = runways?.find((r) => r[2]);
  const compared = state.compareIds.includes(a.id);
  const filterNote = !state.filtered.includes(a) ? '<p class="small-note">Letiště je vybrané mimo aktuální filtr mapy.</p>' : '';
  const fr24 = a.iata && a.scheduled ? `https://www.flightradar24.com/data/airports/${encodeURIComponent(a.iata.toLowerCase())}` : '';
  return `<section class="card detail" id="airport-detail" tabindex="-1" aria-labelledby="airport-name">
    <div class="detail-heading"><div class="tag-group"><span class="code-tag">${esc(code(a))}</span>${a.icao && a.icao !== code(a) ? `<span class="code-tag secondary">${esc(a.icao)}</span>` : ''}</div><button type="button" class="icon-button" data-close-airport aria-label="Zavřít detail letiště">${icon('close')}</button></div>
    <h2 id="airport-name">${esc(a.name)}</h2><p class="detail-place">${icon('pin')}${esc([a.city, a.countryName].filter(Boolean).join(' · '))}</p>${filterNote}
    <div class="detail-traffic"><div class="detail-traffic-top"><span>Počet cestujících</span>${yearSwitch(state.year)}</div>
      ${passenger ? `<p class="traffic-number" style="--series:${colors[state.year]}">${inMillions(passenger)}</p><p class="small-note">${localized(passenger)} cestujících · ${a.traffic[state.year][0]}. místo na světě</p>` : `<p class="missing">Mimo zveřejněný žebříček ${state.year}</p>`}
      ${change != null ? `<p class="change">${change > 0 ? '+' : ''}${decimal.format(change)} % <span>mezi roky 2012 a 2025</span></p>` : ''}
    </div>
    ${runwayPlan(a, runways || [])}
    <dl class="detail-facts"><div><dt>Kategorie</dt><dd>${typeNames[a.type]}</dd></div><div><dt>Pravidelná doprava</dt><dd>${a.scheduled ? 'Ano' : 'Ne'}</dd></div><div><dt>Nadmořská výška</dt><dd>${localized(a.elevation, ' m n. m.')}</dd></div><div><dt>Nejdelší dráha</dt><dd>${isLoading ? 'Načítám…' : localized(longest?.[2], ' m')}</dd></div><div class="coordinates"><dt>Souřadnice · WGS 84</dt><dd>${decimal.format(Math.abs(a.position[1]))}° ${a.position[1] < 0 ? 'j. š.' : 's. š.'}, ${decimal.format(Math.abs(a.position[0]))}° ${a.position[0] < 0 ? 'z. d.' : 'v. d.'}</dd></div></dl>
    ${runways?.length ? `<details class="runways"><summary>${icon('runway')} Evidované otevřené dráhy (${runways.length})</summary><ul>${runways.map((r) => `<li><b>${esc([r[0], r[1]].filter(Boolean).join(' / ') || 'Bez označení')}</b><span>${localized(r[2], ' m')}${r[3] ? ` · ${esc(r[3])}` : ''}</span></li>`).join('')}</ul></details>` : ''}
    <div class="detail-actions"><button type="button" class="button full primary" data-compare-airport="${esc(a.id)}" aria-pressed="${compared}">${icon(compared ? 'check' : 'compare')} ${compared ? 'Odebrat z porovnání' : 'Přidat k porovnání'}</button>
      ${fr24 ? `<a class="button full" href="${fr24}" target="_blank" rel="noopener noreferrer">${icon('plane')} Přílety a odlety · FR24 ${icon('link')}</a>` : ''}
      ${a.website ? `<a class="text-link" href="${esc(a.website)}" target="_blank" rel="noopener noreferrer">Web letiště ${icon('link')}</a>` : ''}
      ${a.wikipedia ? `<a class="text-link" href="${esc(a.wikipedia)}" target="_blank" rel="noopener noreferrer">Wikipedie ${icon('link')}</a>` : ''}
    </div>
  </section>`;
}

export const regionOptions = (active) => `<option value="">Celý svět</option>${Object.entries(regions).map(([id, name]) => `<option value="${id}"${id === active ? ' selected' : ''}>${name}</option>`).join('')}`;

export function rankingTable(state, ranked) {
  const { year, region } = state;
  return `<section class="card ranking-card">
    <div class="panel-header"><div><p class="eyebrow">CESTUJÍCÍ ZA KALENDÁŘNÍ ROK</p><h2>Světové pořadí ${year}</h2><p>Výběr ${year === 2025 ? '20' : '25'} nejrušnějších letišť podle ACI. Pořadí zůstává světové i při filtrování.</p></div>
      <div class="panel-controls">${yearSwitch(year)}<label class="select-control"><span class="sr-only">Kontinent v žebříčku</span>${icon('pin')}<select data-region>${regionOptions(region)}</select>${icon('chevron')}</label><button class="button" type="button" data-download ${ranked.length ? '' : 'disabled'}>${icon('download')} CSV</button></div>
    </div>
    ${ranked.length ? `<table class="rank-table"><thead><tr><th scope="col">Pořadí</th><th scope="col">Letiště</th><th scope="col" class="country-column">Země / území</th><th scope="col" class="volume-column">Cestující</th><th scope="col" class="exact-column">Celkem</th></tr></thead><tbody>${ranked.map((a) => `<tr><td class="rank-no">${a.traffic[year][0]}.</td><td><button class="table-airport" type="button" data-airport="${esc(a.id)}"><b>${esc(code(a))}</b><span>${esc(a.name)}</span></button></td><td class="country-column">${esc(a.countryName)}</td><td class="volume-column">${progress(value(a, year), year)}</td><td class="exact-column">${localized(value(a, year))}</td></tr>`).join('')}</tbody></table>` : '<p class="empty-note padded">V této oblasti nejsou žádná letiště z vybraného žebříčku.</p>'}
  </section>`;
}

export function comparison(airports, fallback, getRunways, loading) {
  const codes = airports.map(code);
  const rows = [
    ['Kategorie', (a) => typeNames[a.type]], ['Pravidelná doprava', (a) => a.scheduled ? 'Ano' : 'Ne'],
    ['Nadmořská výška', (a) => localized(a.elevation, ' m n. m.')],
    ['Evidované otevřené dráhy', (a) => loading ? 'Načítám…' : localized(getRunways(a)?.length)],
    ['Nejdelší dráha', (a) => loading ? 'Načítám…' : localized(getRunways(a)?.find((r) => r[2])?.[2], ' m')],
  ];
  return `<section class="comparison">
    <div class="compare-pair">${[0, 1].map((index) => {
      const airport = airports[index];
      if (!airport) return `<section class="card compare-empty"><span class="total-icon">${icon('plane')}</span><h2>Přidat ${index === 0 ? 'první' : 'druhé'} letiště</h2><p>Použijte vyhledávání podle názvu, města nebo kódu.</p><button class="button" type="button" data-focus-search>${icon('search')} Hledat letiště</button><div class="suggestions">${fallback.filter((a) => !airports.includes(a)).slice(0, 3).map((a) => `<button type="button" data-compare-airport="${esc(a.id)}">${esc(code(a))} · ${esc(a.city || a.countryName)}</button>`).join('')}</div></section>`;
      return `<section class="card compare-airport"><div class="detail-heading"><span class="code-tag">${esc(code(airport))}</span><button class="icon-button" type="button" data-compare-airport="${esc(airport.id)}" aria-label="Odebrat ${esc(code(airport))}">${icon('close')}</button></div><h2>${esc(airport.name)}</h2><p>${esc([airport.city, airport.countryName].filter(Boolean).join(' · '))}</p><button class="button" type="button" data-airport="${esc(airport.id)}">${icon('pin')} Otevřít v mapě</button></section>`;
    }).join('')}</div>
    ${airports.length === 2 ? `<div class="card distance" aria-label="Vzdušná vzdálenost"><span class="total-icon">${icon('ruler')}</span><div><h2>${localized(geodesic(airports[0].position, airports[1].position), ' km')}</h2><p>Vzdušná vzdálenost · ${codes.map(esc).join(' a ')}</p></div><button type="button" class="button" data-compare-map>${icon('globe')} Zobrazit spojnici</button></div>` : ''}
    ${airports.length ? `<div class="compare-panels"><section class="card comparison-traffic"><h2>Osobní doprava</h2><p>Počet cestujících v ročních žebříčcích ACI. Prázdná hodnota znamená, že letiště v daném žebříčku chybí.</p><div class="compare-series">${[...years].reverse().map((year) => `<section><h3 style="color:${colors[year]}">${year}</h3>${airports.map((a) => `<div class="series-row"><b>${esc(code(a))}</b>${value(a, year) ? `${progress(value(a, year), year)}<span>${inMillions(value(a, year))}</span>` : '<span class="absent">Mimo žebříček</span>'}</div>`).join('')}</section>`).join('')}</div></section>
    <section class="card compare-facts"><h2>Parametry letišť</h2><table><thead><tr><th scope="col">Parametr</th>${codes.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(([title, display]) => `<tr><th scope="row">${title}</th>${airports.map((a) => `<td>${esc(display(a))}</td>`).join('')}</tr>`).join('')}</tbody></table></section></div>` : ''}
  </section>`;
}
