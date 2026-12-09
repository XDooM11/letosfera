"""Join airport reference data, ACI rankings and the legacy OpenFlights network."""
import csv
import json
import math
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / 'input'
data = root / 'src' / 'data'
passengers = {r['ident']: [int(r['rank']), int(r['passengers'])] for r in csv.DictReader((folder / 'traffic.csv').open()) if r['year'] == '2025'}
cargo = dict(zip('HKG PVG ANC SDF MIA MEM ICN DOH TPE CAN DXB ORD NRT SIN LAX SZX FRA IST CDG LHR'.split(),
                 [5066345,4091941,3854614,3396437,3128165,2969502,2954684,2614214,2499899,2439248,2146173,2125628,2097966,2093900,2070220,2061455,2026789,1980600,1939526,1591964]))
cargo = {code: [rank, value] for rank, (code, value) in enumerate(cargo.items(), 1)}
with (folder / 'airports.csv').open(encoding='utf-8-sig', newline='') as source:
    catalog = [r for r in csv.DictReader(source) if r['iata_code'] and r['scheduled_service'] == 'yes' and r['type'] != 'closed']
catalog.sort(key=lambda r: (r['type'] != 'large_airport', r['type'] != 'medium_airport', r['id']))
airports = {}
for r in catalog:
    code = r['iata_code']
    airports.setdefault(code, [code, r['name'], r['municipality'], r['icao_code'], round(float(r['longitude_deg']), 4),
                               round(float(r['latitude_deg']), 4), passengers.get(r['ident']), cargo.get(code)])
assert sum(bool(r[6]) for r in airports.values()) == 20
assert sum(bool(r[7]) for r in airports.values()) == 20
assert all(abs(r[4]) <= 180 and abs(r[5]) <= 90 for r in airports.values())
links = Counter()
with (folder / 'routes.dat').open(encoding='utf-8', newline='') as source:
    for r in csv.reader(source):
        if len(r) == 9 and r[7] == '0' and r[2] != r[4] and r[2] in airports and r[4] in airports and 'IST' not in (r[2], r[4]):
            links[tuple(sorted((r[2], r[4])))] += 1

def distance(pair):
    a, b = [airports[k] for k in pair]
    x, y = math.radians(a[5]), math.radians(b[5])
    cosine = math.sin(x)*math.sin(y) + math.cos(x)*math.cos(y)*math.cos(math.radians(b[4]-a[4]))
    return 6371 * math.acos(max(-1, min(1, cosine)))

hubs = 'PRG LHR FRA CDG AMS DXB DOH HKG SIN HND NRT ICN SYD MEL AKL LAX SFO JFK ATL YYZ MEX GRU EZE LIM SCL BOG JNB CPT NBO ADD CAI DEL BOM BKK KUL PEK PVG ANC HNL MIA MAD LIS KEF ARN HEL OSL'.split()
selection = set()
for hub in hubs:
    candidates = sorted((p for p in links if hub in p), key=lambda p: (-int(all(k in hubs for k in p)), -links[p], -distance(p), p))
    selection.update(candidates[:4])
    selection.update(sorted((p for p in candidates if all(k in hubs for k in p)), key=lambda p: -distance(p))[:2])
for name, payload in [('airports', sorted(airports.values())), ('routes', sorted(selection))]:
    (data / f'{name}.json').write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
print(f'{len(airports)} airports and {len(selection)} selected connections')
