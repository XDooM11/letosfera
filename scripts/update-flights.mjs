import { writeFile } from 'node:fs/promises';

const regions = [
  ['Evropa', 50, 9], ['Východ USA', 39, -77], ['Západ USA', 36, -119], ['Východní Asie', 33, 134],
  ['Jihovýchodní Asie', 13, 104], ['Perský záliv', 26, 53], ['Jižní Amerika', -23, -44], ['Austrálie', -34, 148],
];
const positions = new Map();
const coverage = [];
for (const [region, lat, lon] of regions) {
  try {
    const response = await fetch(`https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/250`, { signal: AbortSignal.timeout(12000) });
    if (response.status === 429) { console.warn('adsb.lol rate limit', response.headers.get('retry-after')); break; }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const snapshot = await response.json();
    if (!Array.isArray(snapshot.ac)) throw new Error('Invalid response');
    coverage.push(region);
    for (const a of snapshot.ac) {
      const call = (a.flight || '').trim();
      if (!/^[A-Z]{3}[A-Z0-9]{1,5}$/.test(call) || !a.hex || !Number.isFinite(a.lon) || !Number.isFinite(a.lat)
        || !Number.isFinite(a.alt_baro) || a.alt_baro < 1500 || (a.seen_pos ?? 0) > 60 || positions.has(a.hex)) continue;
      positions.set(a.hex, [call, a.t || '', a.lon, a.lat, Math.round(a.alt_baro * .3048),
        Number.isFinite(a.gs) ? Math.round(a.gs * 1.852) : null, Number.isFinite(a.track) ? a.track : null, region]);
    }
  } catch (error) { console.warn(`${region}: ${error.message}`); }
}
if (!coverage.length || !positions.size) throw new Error('Žádná použitelná pozorování; předchozí snímek zůstává zachován.');
const output = process.argv[2] || 'src/data/flights.json';
await writeFile(output, JSON.stringify({ observedAt: new Date().toISOString(), coverage, flights: [...positions.values()] }) + '\n');
console.log(`${positions.size} aircraft across ${coverage.length} sampled regions`);
