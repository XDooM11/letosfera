import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

const sphere = { type: 'Sphere' };
const radians = Math.PI / 180;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const distance = (a, b) => 6371.0088 * geoDistance(a, b);
export const statRadius = (value, max) => 19 * Math.sqrt(value / max);
export const ribbonWidth = (count) => 2.4 * count / 1e6;

export function globe(canvas, topology, countryLabels, select) {
  const land = feature(topology, topology.objects.land);
  const borders = mesh(topology, topology.objects.countries, (a, b) => a !== b);
  const grid = geoGraticule10();
  const ctx = canvas.getContext('2d');
  const projection = geoOrthographic().clipAngle(90).precision(.5);
  const path = geoPath(projection, ctx);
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
    let previous;
    ctx.beginPath();
    for (const [coords, height] of route.arc) {
      const [x, y, visible] = point(coords, height);
      if (!visible) { previous = undefined; continue; }
      if (previous) {
        ctx.lineTo(x, y);
        hits.push({ x, y, previous, r: Math.max(5, ribbonWidth(route.passengers || 0) / 2), item: route, priority: 2 });
      } else ctx.moveTo(x, y);
      previous = [x, y];
    }
    ctx.strokeStyle = route.passengers ? strong ? '#ffdb69' : '#ffc34491' : strong ? '#eee5c2' : '#cabf8b81';
    ctx.lineWidth = route.passengers ? ribbonWidth(route.passengers) : strong ? 2.2 : 1.15;
    ctx.setLineDash(route.passengers ? [] : [4, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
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
    const { mode, routes, airports, catalog, selected } = state;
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
    if (zoom < 4) drawShape(grid, null, '#d6c48b22', 1);
    drawShape(borders, null, '#dfd4a669', zoom > 3 ? 1.25 : .85);

    if (mode === 'flows') {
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
      hits.push({ x, y, r: 4.5, item, priority: 0 });
    }
    const names = [];
    for (const item of airports) {
      const chosen = item === selected;
      const [x, y, visible] = point(item.position);
      if (!visible || x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;
      let r = 5;
      if (mode === 'flows' || !item.passengers) {
        ring(x, y, chosen ? 7 : 3.2, chosen ? '#fff1be' : '#dfb35e');
      } else {
        r = statRadius(item.passengers[1], airports[0].passengers[1]);
        ring(x, y, r, '#ffc85053', '#f4c769', 2);
      }
      if (chosen) ring(x, y, r + 5, null, '#fff3ba', 2);
      hits.push({ x, y, r: Math.max(8, r), item, priority: 0 });
      if (chosen || (names.length < 7 && width > 640 && (zoom > 4 || mode === 'passengers' || ['PRG','LHR','JFK','GRU','JNB','DXB','SIN','SYD','HND'].includes(item.code)))) {
        if (chosen || !names.some(([nx, ny]) => Math.hypot(x - nx, y - ny) < 70)) names.push([x, y, item]);
      }
    }
    const taken = names.map(([x, y]) => [x - 6, y - 25, x + 47, y + 7]);
    ctx.font = `${zoom >= 4 ? 12 : 10}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    for (const { name, position, rank } of countryLabels) {
      if (rank > (zoom >= 7 ? 9 : zoom >= 2.5 ? 5 : 2)) continue;
      const [x, y, visible] = point(position);
      const half = ctx.measureText(name).width / 2 + 5;
      if (!visible || x < half + 10 || x > width - half - 10 || y < 54 || y > height - 31) continue;
      const box = [x - half, y - 12, x + half, y + 5];
      if (taken.some(([a, b, c, d]) => a < box[2] && c > box[0] && b < box[3] && d > box[1])) continue;
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#36372ba6'; ctx.fillStyle = '#f1ead2b5';
      ctx.strokeText(name, x, y); ctx.fillText(name, x, y);
      taken.push(box);
    }
    ctx.textAlign = 'start';
    for (const [x, y, item] of names) label(item, x, y, item === selected ? '#fff1bb' : '#e9d7a1');
  }

  function schedule() { if (!pending) pending = requestAnimationFrame(draw); }
  new ResizeObserver(() => {
    width = canvas.clientWidth; height = canvas.clientHeight;
    dpi = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * dpi); canvas.height = Math.round(height * dpi);
    schedule();
  }).observe(canvas);

  function changeZoom(multiplier) { cancelAnimationFrame(moving); zoom = clamp(zoom * multiplier, .72, 24); schedule(); }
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
      const d = hit.previous ? segmentDistance(x, y, ...hit.previous, hit.x, hit.y) : Math.hypot(hit.x - x, hit.y - y);
      if (d < hit.r && (hit.priority < priority || hit.priority === priority && d < score)) {
        closest = hit.item; score = d; priority = hit.priority;
      }
    }
    return closest;
  }
  function segmentDistance(x, y, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(ax + t * dx - x, ay + t * dy - y);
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
  }, focusAirport(coords) { focus(coords, Math.max(1.45, zoom)); } };
}

export function buildRoute(a, b) {
  const interpolate = geoInterpolate(a.position, b.position);
  const lift = Math.min(.24, .20 * interpolate.distance);
  const arc = Array.from({ length: 41 }, (_, i) => [interpolate(i / 40), Math.sin(i / 40 * Math.PI) * lift]);
  return { id: `${a.code}-${b.code}`, a, b, arc, length: distance(a.position, b.position) };
}
