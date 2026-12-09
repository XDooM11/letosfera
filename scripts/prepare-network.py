"""Join airport reference data, dates of opening, and the OpenFlights archive."""
import csv
import json
import math
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1]
folder = root / 'input'
data = root / 'src' / 'data'


def rows(filename):
    with (folder / filename).open(encoding='utf-8-sig', newline='') as source:
        yield from csv.DictReader(source)


def write(name, payload):
    (data / f'{name}.json').write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def safe_url(url):
    try:
        value = urlsplit(url)
        if value.scheme in {'http', 'https'} and value.hostname and not value.username:
            return url
    except ValueError:
        pass
    return ''


def distance(a, b):
    x, y = math.radians(a[1]), math.radians(b[1])
    cosine = math.sin(x)*math.sin(y) + math.cos(x)*math.cos(y)*math.cos(math.radians(b[0]-a[0]))
    return 6371 * math.acos(max(-1, min(1, cosine)))


openings = defaultdict(set)
for row in rows('wikidata-airport-openings.csv'):
    year = row['opening'][:4]
    item = row['airport'].rsplit('/', 1)[-1]
    if year.isdigit() and 1900 <= int(year) <= 2026 and item.startswith('Q') and item[1:].isdigit():
        openings[row['iata']].add((int(year), item))

passengers = {r['ident']: [int(r['rank']), int(r['passengers'])] for r in rows('traffic.csv') if r['year'] == '2025'}
catalog = [r for r in rows('airports.csv') if r['iata_code'] and r['scheduled_service'] == 'yes' and r['type'] != 'closed']
catalog.sort(key=lambda r: (r['type'] != 'large_airport', r['type'] != 'medium_airport', r['id']))
airports = {}
for r in catalog:
    code = r['iata_code']
    dates = openings[code]
    opening = list(next(iter(dates))) if len(dates) == 1 and code not in {'IST', 'BER', 'DOH', 'BKK', 'MUC', 'OSL', 'KUL', 'HKG'} else None
    opening = {'PRG': [1937, 'PRG'], 'JFK': [1948, 'JFK'], 'SYD': [1920, 'SYD'], 'HND': [1931, 'HND']}.get(code, opening)
    airports.setdefault(code, [code, r['name'], r['municipality'], r['icao_code'], round(float(r['longitude_deg']), 4),
                               round(float(r['latitude_deg']), 4), passengers.get(r['ident']), r['iso_country'],
                               round(float(r['elevation_ft']) * .3048) if r['elevation_ft'] else None, safe_url(r['home_link']),
                               safe_url(r['wikipedia_link']), opening])
assert sum(bool(r[6]) for r in airports.values()) == 20
assert all(abs(r[4]) <= 180 and abs(r[5]) <= 90 for r in airports.values())

historical = {}
with (folder / 'openflights-airports.dat').open(encoding='utf-8', newline='') as source:
    for r in csv.reader(source):
        if r[4] in airports and distance(airports[r[4]][4:6], (float(r[7]), float(r[6]))) <= 25:
            historical[r[0]] = r[4]
links = Counter()
with (folder / 'routes.dat').open(encoding='utf-8', newline='') as source:
    for r in csv.reader(source):
        if len(r) == 9 and r[7] == '0' and r[2] != r[4] and historical.get(r[3]) == r[2] and historical.get(r[5]) == r[4]:
            links[tuple(sorted((r[2], r[4])))] += 1
write('airports', sorted(airports.values()))
write('routes', [[*pair, links[pair]] for pair in sorted(links)])
geography = json.loads((folder / 'ne-50m-countries.geojson').read_text(encoding='utf-8'))
labels = []
for region in geography['features']:
    props = region['properties']
    code = props['ISO_A2_EH']
    if code == '-99':
        code = {'Kosovo': 'XK', 'Somaliland': '', 'N. Cyprus': ''}.get(props['NAME'], '')
    name = {'W. Sahara': 'Západní Sahara', 'N. Cyprus': 'Severní Kypr'}.get(props['NAME'], props['NAME'])
    if props['LABEL_X'] is not None and props['LABEL_Y'] is not None:
        labels.append([code, name, round(props['LABEL_X'], 4), round(props['LABEL_Y'], 4), props['LABELRANK']])
write('labels', sorted(labels, key=lambda row: row[-1]))
print(f'{len(airports)} airports, {sum(bool(r[-1]) for r in airports.values())} dates of opening, {len(links)} archive connections')
