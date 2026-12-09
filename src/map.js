import { geoDistance, geoEqualEarth, geoGraticule, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import { feature, mesh } from 'topojson-client';
import { byId, escapeHTML, inMillions, integer, radius } from './ui.js';

const earth = { type: 'Sphere' };
const geodesic = (a, b) => 6371.0088 * geoDistance(a, b);
const largeLabels = [
  [[-119, 53], 'SEVERNÍ AMERIKA'], [[-57, -22], 'JIŽNÍ AMERIKA'], [[18, 61], 'EVROPA'],
  [[20, 7], 'AFRIKA'], [[92, 54], 'ASIE'], [[137, -29], 'OCEÁNIE'],
];
const cameras = { NA: [[-101, 42], 2.5], SA: [[-62, -17], 2.7], EU: [[16, 50], 3.8], AF: [[20, 4], 2.7],
  AS: [[93, 34], 2.5], OC: [[140, -23], 2.65], AN: [[0, -76], 2.5] };
const colors = { 2025: '#6ce6d5', 2012: '#ffcb8b', compare: '#ffa776' };

export function makeMap(element, world, selectAirport, regionAtReset) {
  const land = feature(world, world.objects.land);
  const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
  const grid = geoGraticule().step([30, 20]).extent([[-180, -80], [180, 80]])();
  const svg = select(element).append('svg').attr('class', 'basemap').attr('aria-hidden', 'true');
  const base = svg.append('g');
  const globe = base.append('path').attr('class', 'map-globe');
  const landPath = base.append('path').attr('class', 'land');
  const gridPath = base.append('path').attr('class', 'graticule');
  const bordersPath = base.append('path').attr('class', 'borders');
  const connector = base.append('path').attr('class', 'connector');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  element.append(canvas);
  const ctx = canvas.getContext('2d');
  const popup = element.appendChild(document.createElement('div'));
  popup.className = 'map-tooltip';
  popup.hidden = true;

  const projection = geoEqualEarth().precision(.35);
  const path = geoPath(projection);
  const zoomer = zoom().scaleExtent([1, 24]).clickDistance(5).duration(0).on('zoom', (event) => {
    transform = event.transform;
    hideTooltip();
    requestDraw();
  });
  const target = select(element).call(zoomer);
  let transform = zoomIdentity;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let symbolScale = 1;
  let state;
  let hits = [];
  let renderedSelected = null;
  let pending = false;
  const points = new WeakMap();
  let projectionVersion = 0;

  function project(airport) {
    const stored = points.get(airport);
    if (stored?.version === projectionVersion) return stored.position;
    const position = projection(airport.position);
    points.set(airport, { version: projectionVersion, position });
    return position;
  }

  function resize() {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || (width === box.width && height === box.height)) return;
    const center = width && height ? projection.invert(transform.invert([width / 2, height / 2])) : null;
    width = box.width;
    height = box.height;
    symbolScale = Math.max(.65, Math.min(1, width / 610));
    element.parentElement.style.setProperty('--symbol-scale', symbolScale);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    svg.attr('viewBox', `0 0 ${width} ${height}`);
    const margin = width < 600 ? 12 : 25;
    projection.fitExtent([[margin, margin], [width - margin, height - margin]], earth);
    projectionVersion += 1;
    globe.attr('d', path(earth));
    gridPath.attr('d', path(grid));
    landPath.attr('d', path(land));
    bordersPath.attr('d', path(borders));
    const sphereBounds = path.bounds(earth);
    zoomer.extent([[0, 0], [width, height]]).translateExtent([
      [sphereBounds[0][0] - width * .26, sphereBounds[0][1] - height * .32],
      [sphereBounds[1][0] + width * .26, sphereBounds[1][1] + height * .32],
    ]);
    if (center && transform.k > 1) moveTo(center, transform.k);
    else reset(regionAtReset());
    requestDraw();
  }

  function moveTo(coords, scale) {
    if (!width || !height) return;
    const [x, y] = projection(coords);
    const next = zoomIdentity.translate(width / 2 - x * scale, height / 2 - y * scale).scale(scale);
    target.call(zoomer.transform, zoomer.constrain()(next, zoomer.extent().call(element), zoomer.translateExtent()));
  }

  function reset(region = '') {
    const camera = cameras[region];
    if (camera) moveTo(...camera);
    else target.call(zoomer.transform, zoomIdentity);
  }

  function action(which) {
    if (which === 'reset') reset();
    else target.call(zoomer.scaleBy, which === 'in' ? 1.53 : 1 / 1.53);
  }

  function requestDraw() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; draw(); });
  }

  function circle(x, y, r, fill, stroke, weight = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke(); }
  }

  function isVisible(x, y, margin = 30) {
    return x >= -margin && x <= width + margin && y >= -margin && y <= height + margin;
  }

  function draw() {
    if (!state || !width || !height) return;
    const { airports, year, layers, selected, compared } = state;
    const color = colors[year];
    base.attr('transform', transform.toString());
    gridPath.attr('display', layers.grid ? null : 'none');
    bordersPath.attr('display', layers.borders ? null : 'none');
    const route = compared.length === 2 ? { type: 'LineString', coordinates: compared.map((a) => a.position) } : null;
    connector.attr('d', route ? path(route) : null);
    const visiblePixels = [];
    const hubs = [];
    const catalogCells = new Map();
    const cell = transform.k < 2 ? 10 : transform.k < 5 ? 7 : transform.k < 12 ? 5 : 3;
    for (const airport of airports) {
      const [x, y] = transform.apply(project(airport));
      if (!isVisible(x, y)) continue;
      const movement = layers.traffic ? airport.traffic[year] : null;
      const pixel = { airport, x, y, movement };
      if (movement) hubs.push(pixel);
      else if (layers.airports) {
        const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
        if (!catalogCells.has(key)) catalogCells.set(key, pixel);
      }
    }

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const dotSize = transform.k < 2 ? 1.55 : 2;
    for (const pixel of catalogCells.values()) {
      const { airport, x, y } = pixel;
      if (airport === selected || compared.includes(airport)) continue;
      if (airport.scheduled) circle(x, y, dotSize, '#769caf');
      else circle(x, y, dotSize, null, '#597587', .9);
      visiblePixels.push({ ...pixel, r: 5 });
    }
    if (transform.k < 2.4 && width > 620) drawContinentLabels();

    const labels = [];
    hubs.sort((a, b) => a.movement[0] - b.movement[0]);
    for (const pixel of hubs) {
      const { airport, x, y, movement } = pixel;
      const r = radius(movement[1]) * symbolScale;
      circle(x, y, r, `${color}36`, `${color}dc`, 1.35);
      circle(x, y, 1.8, color);
      visiblePixels.push({ ...pixel, r });
      if (width > 535 && (transform.k >= 2.3 || movement[0] <= 10)) labels.push({ x, y, r, airport });
    }

    for (const airport of compared) {
      const [x, y] = transform.apply(project(airport));
      if (!isVisible(x, y)) continue;
      circle(x, y, 7, '#211e28', colors.compare, 2);
      circle(x, y, 2.5, colors.compare);
      visiblePixels.push({ airport, x, y, r: 10 });
    }
    if (selected) {
      const [x, y] = transform.apply(project(selected));
      if (isVisible(x, y)) {
        const movement = layers.traffic ? selected.traffic[year] : null;
        const r = movement && airports.includes(selected) ? radius(movement[1]) * symbolScale : 8;
        circle(x, y, r + 5, null, '#e8ffff', 1.1);
        circle(x, y, 3.4, '#e8ffff');
        visiblePixels.push({ airport: selected, x, y, r: r + 5 });
        labels.unshift({ x, y, r: r + 4, airport: selected });
      }
    }
    const footprints = [...visiblePixels.filter((pixel) => pixel.movement).map(({ x, y, r }) => [x - r, y - r, x + r, y + r])];
    const labelIds = new Set();
    for (const row of labels) {
      if (labelIds.has(row.airport.id)) continue;
      labelIds.add(row.airport.id);
      drawAirportLabel(row, footprints, row.airport === selected);
    }
    hits = visiblePixels;
    renderedSelected = selected;
    updateScale();
  }

  function drawContinentLabels() {
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a0b6bf';
    ctx.strokeStyle = '#182a37';
    ctx.lineWidth = 3;
    for (const [coordinates, text] of largeLabels) {
      const [x, y] = transform.apply(projection(coordinates));
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    }
  }

  function drawAirportLabel({ x, y, r, airport }, footprints, selected) {
    const label = airport.iata || airport.icao || airport.id;
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    const labelWidth = ctx.measureText(label).width + 4;
    const positions = [[x + r + 5, y + 4], [x - r - labelWidth - 5, y + 4], [x - labelWidth / 2, y - r - 5],
      [x - labelWidth / 2, y + r + 14]];
    for (const [left, baseline] of positions) {
      const box = [left - 2, baseline - 10, left + labelWidth, baseline + 3];
      if (box[0] < 5 || box[2] > width - 5 || box[1] < 8 || box[3] > height - 8) continue;
      if (footprints.some(([a, b, c, d]) => a < box[2] && c > box[0] && b < box[3] && d > box[1])) continue;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#0b1521';
      ctx.strokeText(label, left, baseline);
      ctx.fillStyle = selected ? '#f0ffff' : '#cbe5e8';
      ctx.fillText(label, left, baseline);
      footprints.push(box);
      return;
    }
  }

  function updateScale() {
    const scale = byId('map-scale');
    const center = [width / 2, height / 2];
    const a = projection.invert(transform.invert(center));
    const b = projection.invert(transform.invert([center[0] + 105, center[1]]));
    if (![...a, ...b].every(Number.isFinite) || [a, b].some(([lon, lat]) => Math.abs(lon) > 180 || Math.abs(lat) > 89.5)) {
      scale.hidden = true;
      return;
    }
    const kilometres = geodesic(a, b);
    const magnitude = 10 ** Math.floor(Math.log10(kilometres));
    const length = [5, 2, 1].map((n) => magnitude * n).find((n) => n <= kilometres);
    if (!length || !Number.isFinite(length)) { scale.hidden = true; return; }
    // Find the exact screen length along the central parallel for the rounded distance.
    let low = 0;
    let high = 105;
    for (let step = 0; step < 12; step += 1) {
      const mid = (low + high) / 2;
      const endpoint = projection.invert(transform.invert([center[0] + mid, center[1]]));
      if (geodesic(a, endpoint) < length) low = mid;
      else high = mid;
    }
    scale.hidden = false;
    scale.firstElementChild.textContent = `${integer.format(length)} km`;
    scale.lastElementChild.style.width = `${high}px`;
  }

  function hitAt(x, y) {
    let match = null;
    let smallest = Infinity;
    for (const pixel of hits) {
      const distance = Math.hypot(pixel.x - x, pixel.y - y);
      if (distance > pixel.r + 2) continue;
      const score = distance - (pixel.airport === renderedSelected && distance < 7 ? 8 : 0);
      if (score <= smallest) { match = pixel; smallest = score; }
    }
    return match;
  }

  function pointer(event) {
    const { left, top } = element.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  }

  function hideTooltip() {
    popup.hidden = true;
    element.classList.remove('has-hit');
  }

  element.addEventListener('pointermove', (event) => {
    if (event.buttons || event.pointerType === 'touch') return hideTooltip();
    const hit = hitAt(...pointer(event));
    if (!hit) return hideTooltip();
    const { airport, x, y, movement } = hit;
    element.classList.add('has-hit');
    popup.hidden = false;
    popup.innerHTML = `<b>${escapeHTML(airport.iata || airport.icao || airport.id)}</b> ${escapeHTML(airport.name)}${movement ? `<span>${inMillions(movement[1])} cestujících · ${state.year}</span>` : ''}`;
    popup.style.left = `${Math.max(6, Math.min(x + 13, width - popup.offsetWidth - 6))}px`;
    popup.style.top = `${Math.max(6, y - popup.offsetHeight - 14)}px`;
  });
  element.addEventListener('pointerleave', hideTooltip);
  element.addEventListener('click', (event) => {
    const hit = hitAt(...pointer(event));
    if (hit) selectAirport(hit.airport);
  });
  element.addEventListener('keydown', (event) => {
    const shifts = { ArrowUp: [0, 55], ArrowDown: [0, -55], ArrowLeft: [55, 0], ArrowRight: [-55, 0] };
    if (shifts[event.key]) target.call(zoomer.translateBy, ...shifts[event.key].map((step) => step / transform.k));
    else if (event.key === '+' || event.key === '=') action('in');
    else if (event.key === '-') action('out');
    else if (event.key === 'Home') reset();
    else return;
    event.preventDefault();
  });

  const observer = new ResizeObserver(resize);
  observer.observe(element);
  return { update(next) { state = next; hideTooltip(); requestDraw(); }, action, reset, resize,
    focus(airport) { moveTo(airport.position, Math.max(transform.k, 3.6)); } };
}

export { colors, geodesic };
