import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

const sphere = { type: 'Sphere' };
const radians = Math.PI / 180;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const distance = (a, b) => 6371.0088 * geoDistance(a, b);
export function globe(canvas, topology, countryLabels, select, initialPosition) {
  const land = feature(topology, topology.objects.land);
  const borders = mesh(topology, topology.objects.countries, (a, b) => a !== b);
  const grid = geoGraticule10();
  const ctx = canvas.getContext('2d');
  const panel = document.getElementById('panel');
  const header = document.querySelector('.top');
  const projection = geoOrthographic().clipAngle(90).precision(.5);
  const path = geoPath(projection, ctx);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let center = initialPosition;
  let zoom = window.innerWidth <= 740 ? 3.65 : 4.65;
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
        hits.push({ x, y, previous, r: 5, item: route, priority: 2 });
      } else ctx.moveTo(x, y);
      previous = [x, y];
    }
    ctx.strokeStyle = strong ? '#ffe49a' : '#ffcb5ca6';
    ctx.lineWidth = strong ? 3 : 1.55;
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
    const { routes, airports, catalog, selected, activeRoute } = state;
    const mobile = width <= 740;
    const panelBox = panel.getBoundingClientRect();
    const headerBottom = header.getBoundingClientRect().bottom;
    const viewWidth = mobile ? width : panelBox.left;
    const viewHeight = mobile ? panelBox.top - headerBottom : height - headerBottom;
    const [cx, cy] = [viewWidth * .5, headerBottom + viewHeight * .48];
    const base = Math.min(viewWidth * .42, Math.max(160, viewHeight) * .48);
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

    for (const route of routes) if (route !== activeRoute) routeLine(route, false);
    if (activeRoute) routeLine(activeRoute, true);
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
      ring(x, y, item.hasTraffic ? 2.55 : zoom > 2.2 ? 1.85 : 1.4, item.hasTraffic ? '#ffd060' : '#c8c3a195');
      hits.push({ x, y, r: 4.5, item, priority: 0 });
    }
    const names = [];
    for (const item of airports) {
      const chosen = item === selected;
      const [x, y, visible] = point(item.position);
      if (!visible || x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;
      ring(x, y, chosen ? 5.5 : item.hasTraffic ? 3.1 : 2.5, item.hasTraffic ? '#ffd060' : '#c8c3a1');
      if (chosen) ring(x, y, 10, null, '#fff3ba', 2);
      hits.push({ x, y, r: 8, item, priority: 0 });
      if (chosen || (names.length < 7 && width > 640 && (zoom > 4 || ['PRG','LHR','JFK','GRU','JNB','DXB','SIN','SYD','HND'].includes(item.code)))) {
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
  const resize = new ResizeObserver(() => {
    width = canvas.clientWidth; height = canvas.clientHeight;
    dpi = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * dpi); canvas.height = Math.round(height * dpi);
    schedule();
  });
  resize.observe(canvas);
  resize.observe(header);
  resize.observe(panel);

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
  return { update(next) { state = next; schedule(); }, activate(action) {
    changeZoom(action === 'in' ? 1.23 : 1 / 1.23);
  }, focusAirport(coords) { focus(coords, clamp(zoom, 3.3, 5)); } };
}

export function buildRoute(a, b) {
  const interpolate = geoInterpolate(a.position, b.position);
  const lift = Math.min(.24, .20 * interpolate.distance);
  const arc = Array.from({ length: 41 }, (_, i) => [interpolate(i / 40), Math.sin(i / 40 * Math.PI) * lift]);
  return { id: `${a.code}-${b.code}`, a, b, arc, length: distance(a.position, b.position) };
}
