"""Produce the public airport snapshot from the unmodified upstream CSVs."""

import argparse
import csv
import json
import math
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / 'input'
LAND_TYPES = {'large_airport': 'large', 'medium_airport': 'medium', 'small_airport': 'small'}


def rows(filename):
    with (INPUT / filename).open(encoding='utf-8-sig', newline='') as source:
        yield from csv.DictReader(source)


def number(raw, digits=5):
    if not raw:
        return None
    value = float(raw)
    return round(value, digits) if math.isfinite(value) else None


def metres(raw):
    value = number(raw)
    return round(value * 0.3048) if value is not None else None


def point(lon, lat):
    lon, lat = number(lon), number(lat)
    if lon is not None and lat is not None and abs(lon) <= 180 and abs(lat) <= 90:
        return [lon, lat]
    return None


def distance_km(a, b):
    lon1, lat1, lon2, lat2 = map(math.radians, [*a, *b])
    delta = math.sin((lat2 - lat1) / 2) ** 2
    delta += math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371.0088 * 2 * math.asin(min(1, math.sqrt(delta)))


def web_url(raw):
    try:
        parsed = urlsplit(raw)
        if parsed.scheme in {'http', 'https'} and parsed.hostname and not parsed.username:
            return raw
    except ValueError:
        pass
    return ''


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def prepare(snapshot):
    ranking = defaultdict(dict)
    by_year = defaultdict(list)
    for row in rows('traffic.csv'):
        year, rank, passengers = (int(row[key]) for key in ('year', 'rank', 'passengers'))
        ident = row['ident']
        assert year not in ranking[ident] and passengers > 0
        ranking[ident][year] = [rank, passengers]
        by_year[year].append((rank, passengers, ident))
    for year, entries in by_year.items():
        assert [row[0] for row in entries] == list(range(1, len(entries) + 1)), year
        assert [row[1] for row in entries] == sorted((row[1] for row in entries), reverse=True), year

    airports = {}
    airports_by_source_id = {}
    counts = Counter()
    for a in rows('airports.csv'):
        counts['source'] += 1
        ident, kind = a['ident'], LAND_TYPES.get(a['type'])
        scheduled = a['scheduled_service'] == 'yes'
        if ident not in ranking and not (kind in {'large', 'medium'} or kind == 'small' and scheduled):
            continue
        coords = point(a['longitude_deg'], a['latitude_deg'])
        if coords is None:
            counts['invalid_position'] += 1
            continue
        assert ident not in airports and a['id'] not in airports_by_source_id
        airports_by_source_id[a['id']] = ident
        airports[ident] = [ident, a['name'], a['municipality'], a['iso_country'], a['continent'] or 'AN',
                           kind or 'other', a['iata_code'], a['icao_code'], *coords[:],
                           metres(a['elevation_ft']), scheduled, web_url(a['home_link']),
                           web_url(a['wikipedia_link']), ranking.get(ident, {})]

    missing = ranking.keys() - airports.keys()
    assert not missing, f'Ranked airports missing in OurAirports: {missing}'
    source_by_rank = {int(row['Rank']): row for row in rows('locations-2012.csv')}
    assert len(source_by_rank) == len(by_year[2012])
    for rank, passengers, ident in by_year[2012]:
        original = source_by_rank[rank]
        offset = distance_km(airports[ident][8:10], point(original['Long'], original['Lat']))
        assert offset < 15, f'Check historical match {ident}: {offset:.2f} km apart'

    runways = defaultdict(list)
    for r in rows('runways.csv'):
        ident = airports_by_source_id.get(r['airport_ref'])
        if ident is None or r['closed'] == '1':
            continue
        length = metres(r['length_ft'])
        runways[ident].append([r['le_ident'], r['he_ident'], length if length and length > 0 else None,
                               r['surface'], point(r['le_longitude_deg'], r['le_latitude_deg']),
                               point(r['he_longitude_deg'], r['he_latitude_deg'])])
    for entries in runways.values():
        entries.sort(key=lambda r: (-(r[2] or 0), r[0], r[1]))

    out = ROOT / 'src' / 'data'
    out.mkdir(exist_ok=True)
    countries = {r['code']: r['name'] for r in rows('countries.csv')}
    write_json(out / 'airports.json', {'snapshot': snapshot,
              'countries': {code: countries.get(code, code) for code in sorted({a[3] for a in airports.values()})},
              'airports': sorted(airports.values()), 'sourceRows': counts['source']})
    write_json(out / 'runways.json', dict(sorted(runways.items())))
    print(f'{len(airports)} airports, {sum(map(len, runways.values()))} runways, {dict(counts)}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot', type=date.fromisoformat, required=True, help='OurAirports download date')
    prepare(parser.parse_args().snapshot.isoformat())
