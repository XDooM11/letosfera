import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';

const sphere = { type: 'Sphere' };
const radians = Math.PI / 180;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const distance = (a, b) => 6371.0088 * geoDistance(a, b);
export const statRadius = (value, max) => 19 * Math.sqrt(value / max);
export const ribbonWidth = (count) => 6 * count / 1e6;

export function globe(canvas, topology, select) {
  const land = feature(topology, topology.objects.land);
  const grid = geoGraticule10();
  const ctx = canvas.getContext('2d');
  const projection = geoOrthographic().clipAngle(90).precision(.5);
  const path = geoPath(projection, ctx);
  const aircraftShape = new Path2D('M0 -8 2 -5 2 -1 8 3 8 5 2 3 2 6 4 8 4 9 0 8 -4 9 -4 8 -2 6 -2 3 -8 5 -8 3 -2 -1 -2 -5Z');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let center = [-19, 27];
  let zoom = 1;
  let width = 0;
  let height = 0;
  let size = 0;
  let dpi = 1;
  let pending = 0;
  let moving = 0;
  let state;
  let drag;
  let hits = [];

  function drawShape(shape, fill, stroke, weight) {
    ctx.beginPath();
    path(shape);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke(); }
  }

  function point(coords, altitude = 0) {
    const [lon, lat] = coords.map((n) => n * radians);
    const [lon0, lat0] = center.map((n) => n * radians);
    const depth = Math.sin(lat) * Math.sin(lat0) + Math.cos(lat) * Math.cos(lat0) * Math.cos(lon - lon0);
    const [x, y] = projection(coords);
    const [cx, cy] = projection.translate();
    const raisedX = cx + (x - cx) * (1 + altitude);
    const raisedY = cy + (y - cy) * (1 + altitude);
    return [raisedX, raisedY, depth >= 0 || Math.hypot(raisedX - cx, raisedY - cy) > size];
  }

  function ring(x, y, radius, fill, stroke, weight = 1.5) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke(); }
  }

  function routeLine(route, strong) {
    let active = false;
    ctx.beginPath();
    for (const [coords, height] of route.arc) {
      const [x, y, visible] = point(coords, height);
      if (!visible) { active = false; continue; }
      if (active) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      active = true;
      hits.push({ x, y, r: Math.max(5, ribbonWidth(route.passengers || 0) / 2), item: route, priority: 2 });
    }
    ctx.strokeStyle = strong ? '#ffdb69' : 'rgba(255,195,68,.44)';
    ctx.lineWidth = route.passengers ? ribbonWidth(route.passengers) : strong ? 4.5 : 2.05;
    ctx.stroke();
  }

  function label(item, x, y, color) {
    ctx.font = '12px "IBM Plex Mono", monospace';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#181814';
    ctx.strokeText(item.code, x + 12, y - 10);
    ctx.fillStyle = color;
    ctx.fillText(item.code, x + 12, y - 10);
  }

  function draw() {
    pending = 0;
    if (!width || !height || !state) return;
    const { mode, routes, flights, airports, catalog, selected } = state;
    const [cx, cy] = [width / 2, height * .49];
    const base = Math.min(width * .405, height * .43);
    size = base * zoom;
    projection.translate([cx, cy]).scale(size).rotate([-center[0], -center[1], 0]);
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    ctx.clearRect(0, 0, width, height);
    hits = [];
    const ocean = ctx.createRadialGradient(cx - size * .29, cy - size * .35, 0, cx, cy, size);
    ocean.addColorStop(0, '#36362d'); ocean.addColorStop(.79, '#24251e'); ocean.addColorStop(1, '#1b1d17');
    drawShape(sphere, ocean, '#69634a', 2);
    const continents = ctx.createLinearGradient(cx - size / 2, cy - size, cx + size / 2, cy + size);
    continents.addColorStop(0, '#77775c'); continents.addColorStop(.47, '#545741'); continents.addColorStop(1, '#343829');
    drawShape(land, continents);
    drawShape(grid, null, '#d6c48b22', 1);

    if (mode === 'routes' || mode === 'flows') {
      for (const route of routes) if (route !== selected) routeLine(route, false);
      if (selected?.arc) routeLine(selected, true);
    }
    const featured = new Set(airports);
    const airportCells = new Set();
    const dotSpacing = zoom < 1.5 ? 13 : zoom < 3 ? 9 : 6;
    for (const item of catalog) {
      if (featured.has(item) || item === selected) continue;
      const [x, y, visible] = point(item.position);
      if (!visible || x < -5 || x > width + 5 || y < -5 || y > height + 5) continue;
      const cell = `${Math.floor(x / dotSpacing)},${Math.floor(y / dotSpacing)}`;
      if (airportCells.has(cell)) continue;
      airportCells.add(cell);
      ring(x, y, zoom > 2.2 ? 2 : 1.4, '#dfd9ab9e');
      hits.push({ x, y, r: 4.5, item, priority: mode === 'flights' ? 1.5 : 0 });
    }
    const sectors = new Map();
    if (mode === 'flights') for (const item of flights) {
      const [x, y, visible] = point(item.position, .005);
      if (!visible || x < -20 || x > width + 20 || y < -20 || y > height + 20 || item === selected) continue;
      const spacing = zoom < 2.3 ? 29 : 14;
      const key = `${Math.floor(x / spacing)},${Math.floor(y / spacing)}`;
      if (!sectors.has(key)) sectors.set(key, []);
      sectors.get(key).push(item);
    }
    const aircraft = [];
    for (const members of sectors.values()) {
      if (members.length === 1) { aircraft.push(members[0]); continue; }
      const representative = members[0];
      const [x, y] = point(representative.position, .005);
      const r = Math.min(15, 8 + Math.sqrt(members.length));
      ring(x, y, r, '#3a3120', '#ffd060');
      ctx.font = '10px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff0bd';
      ctx.fillText(members.length, x, y + 3.5); ctx.textAlign = 'start';
      hits.push({ x, y, r, item: { kind: 'cluster', members, position: representative.position }, priority: 1 });
    }
    const spots = mode === 'flights' ? [...airports, ...aircraft, ...(selected?.kind === 'flight' ? [selected] : [])] : airports;
    const names = [];
    for (const item of spots) {
      const chosen = item === selected;
      const [x, y, visible] = point(item.position, mode === 'flights' ? .005 : 0);
      if (!visible || x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;
      let r = 5;
      if (item.kind === 'flight') {
        ctx.save();
        ctx.translate(x, y);
        const [lon, lat] = item.position;
        const bearing = (item.track ?? 0) * radians;
        const [tx, ty] = point([lon + Math.sin(bearing) * .06 / Math.max(.15, Math.cos(lat * radians)), lat + Math.cos(bearing) * .06]);
        ctx.rotate(Math.atan2(ty - y, tx - x) + Math.PI / 2);
        ctx.scale(chosen ? 1 : .6, chosen ? 1 : .6);
        ctx.fillStyle = chosen ? '#fff1be' : '#ffc850';
        ctx.fill(aircraftShape);
        ctx.restore();
      } else if (mode === 'routes' || mode === 'flows' || mode === 'flights' || !item[mode]) {
        ring(x, y, chosen ? 7 : 3.2, chosen ? '#fff1be' : '#dfb35e');
      } else {
        r = statRadius(item[mode][1], airports[0][mode][1]);
        ring(x, y, r, '#ffc85053', '#f4c769', 2);
      }
      if (chosen) ring(x, y, r + 5, null, '#fff3ba', 2);
      hits.push({ x, y, r: Math.max(8, r), item, priority: item.kind === 'airport' ? 0 : 1 });
      if (chosen || (names.length < 6 && width > 640 && (mode === 'routes' || mode === 'flows' ? ['PRG','LHR','JFK','GRU','JNB','DXB','SIN','SYD','HND'].includes(item.code) : mode !== 'flights'))) {
        if (chosen || !names.some(([nx, ny]) => Math.hypot(x - nx, y - ny) < 70)) names.push([x, y, item]);
      }
    }
    for (const [x, y, item] of names) label(item, x, y, item === selected ? '#fff1bb' : '#e9d7a1');
  }

  function schedule() { if (!pending) pending = requestAnimationFrame(draw); }
  new ResizeObserver(() => {
    width = canvas.clientWidth; height = canvas.clientHeight;
    dpi = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * dpi); canvas.height = Math.round(height * dpi);
    schedule();
  }).observe(canvas);

  function changeZoom(multiplier) { zoom = clamp(zoom * multiplier, .72, 4); schedule(); }
  function move(dx, dy) {
    cancelAnimationFrame(moving);
    const sensitivity = 118 / Math.max(170, size);
    center = [((center[0] - dx * sensitivity + 540) % 360) - 180, clamp(center[1] + dy * sensitivity, -89, 89)];
    schedule();
  }
  function focus(coords, newZoom = zoom) {
    cancelAnimationFrame(moving);
    if (motion.matches) { center = coords; zoom = newZoom; schedule(); return; }
    const rotation = geoInterpolate(center, coords);
    const previous = zoom;
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / 490);
      const mix = 1 - (1 - t) ** 3;
      center = rotation(mix);
      zoom = previous + (newZoom - previous) * mix;
      schedule();
      if (t < 1) moving = requestAnimationFrame(step);
    }
    moving = requestAnimationFrame(step);
  }
  function hitAt(x, y) {
    let closest, score = Infinity, priority = Infinity;
    for (const hit of hits) {
      const d = Math.hypot(hit.x - x, hit.y - y);
      if (d < hit.r && (hit.priority < priority || hit.priority === priority && d < score)) {
        closest = hit.item; score = d; priority = hit.priority;
      }
    }
    return closest;
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    drag = { x: event.offsetX, y: event.offsetY, distance: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) { canvas.classList.toggle('has-target', Boolean(hitAt(event.offsetX, event.offsetY))); return; }
    const dx = event.offsetX - drag.x, dy = event.offsetY - drag.y;
    drag.distance += Math.abs(dx) + Math.abs(dy);
    if (drag.distance > 3) move(dx, dy);
    drag = { x: event.offsetX, y: event.offsetY, distance: drag.distance };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (drag?.distance < 4) {
      const closest = hitAt(event.offsetX, event.offsetY);
      if (closest) select(closest);
    }
    drag = undefined;
  });
  canvas.addEventListener('pointercancel', () => { drag = undefined; });
  canvas.addEventListener('wheel', (event) => { if (!event.ctrlKey && document.activeElement !== canvas) return;
    event.preventDefault(); changeZoom(event.deltaY < 0 ? 1.13 : 1 / 1.13); }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    const vectors = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] };
    if (vectors[event.key]) move(...vectors[event.key]);
    else if (event.key === '+' || event.key === '=') changeZoom(1.23);
    else if (event.key === '-') changeZoom(1 / 1.23);
    else if (event.key === 'Home') focus([-19, 27], 1);
    else return;
    event.preventDefault();
  });
  return { update(next) { state = next; schedule(); }, focus, activate(action) {
    if (action === 'reset') focus([-19, 27], 1);
    else changeZoom(action === 'in' ? 1.23 : 1 / 1.23);
  } };
}

export function buildRoute(a, b) {
  const interpolate = geoInterpolate(a.position, b.position);
  const lift = Math.min(.25, .055 + .13 * interpolate.distance);
  const arc = Array.from({ length: 41 }, (_, i) => [interpolate(i / 40), Math.sin(i / 40 * Math.PI) * lift]);
  return { id: `${a.code}-${b.code}`, a, b, arc, length: distance(a.position, b.position) };
}
