"""Summarize passenger traffic in published 2025 regional datasets."""
import csv
import io
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[1]
uk = dict(line.split('|') for line in '''HEATHROW|LHR
GATWICK|LGW
MANCHESTER|MAN
STANSTED|STN
LUTON|LTN
LONDON CITY|LCY
EDINBURGH|EDI
GLASGOW|GLA
BIRMINGHAM|BHX
BRISTOL|BRS
NEWCASTLE|NCL
LIVERPOOL (JOHN LENNON)|LPL
LEEDS BRADFORD|LBA
EAST MIDLANDS INTERNATIONAL|EMA
BELFAST INTERNATIONAL|BFS
BELFAST CITY (GEORGE BEST)|BHD
ABERDEEN|ABZ
CARDIFF WALES|CWL'''.splitlines())
partner = dict(line.split('|') for line in '''NEW YORK (JF KENNEDY)|JFK
DUBAI|DXB
DOHA HAMAD|DOH
DUBLIN|DUB
DELHI|DEL
MADRID|MAD
AMSTERDAM|AMS
LOS ANGELES INTERNATIONAL|LAX
SINGAPORE|SIN
FRANKFURT MAIN|FRA
MUNICH|MUC
ISTANBUL|IST
MUMBAI|BOM
MALAGA|AGP
BARCELONA|BCN
TORONTO|YYZ
HONG KONG (CHEK LAP KOK)|HKG
PARIS (CHARLES DE GAULLE)|CDG
ABU DHABI INTERNATIONAL|AUH
ZURICH|ZRH
LISBON|LIS
BOSTON|BOS
CHICAGO (O'HARE)|ORD
MIAMI INTERNATIONAL|MIA
GENEVA|GVA
SAN FRANCISCO|SFO
ISTANBUL (SABIHA GOKCEN)|SAW
NEW YORK (NEWARK)|EWR
COPENHAGEN|CPH
TENERIFE (SURREINA SOFIA)|TFS
ALICANTE|ALC
ATHENS|ATH
DALLAS/FORT WORTH|DFW
STOCKHOLM (ARLANDA)|ARN
WASHINGTON (DULLES)|IAD
ROME (FIUMICINO)|FCO
FARO|FAO
ATLANTA|ATL
RIYADH|RUH
VIENNA|VIE
MILAN (MALPENSA)|MXP
PALMA DE MALLORCA|PMI
TOKYO (HANEDA)|HND
JOHANNESBURG|JNB
ANTALYA|AYT
NICE|NCE
OSLO (GARDERMOEN)|OSL
DUSSELDORF|DUS
PRAGUE|PRG
WARSAW (CHOPIN)|WAW
HELSINKI|HEL
REYKJAVIK (KEFLAVIK)|KEF
BUDAPEST|BUD
BRUSSELS|BRU
HAMBURG|HAM
BERLIN BRANDENBURG|BER
GIBRALTAR|GIB
LARNACA|LCA
PAPHOS|PFO
MALTA|MLA
NAPLES|NAP
PORTO|OPO
VENICE|VCE
GOTHENBURG (LANDVETTER)|GOT
RIGA|RIX
VILNIUS|VNO
TALLINN|TLL
KRAKOW|KRK
SOFIA|SOF
BUCHAREST (OTOPENI)|OTP
ZAGREB|ZAG
LJUBLJANA|LJU
SPLIT|SPU
DUBROVNIK|DBV
GRAZ|GRZ
INNSBRUCK|INN
KLAGENFURT|KLU
SALZBURG|SZG'''.splitlines())
stations = {row[0]: row for row in json.loads((root / 'src/data/airports.json').read_text(encoding='utf-8'))}
station_by_icao = {row[3]: code for code, row in stations.items() if row[3]}
flows = {}
stats = {'PRG': [17750528, 'PRG']}
with (root / 'input/caa-int-2025.csv').open(encoding='utf-8-sig', newline='') as source:
    for row in csv.DictReader(source):
        a = uk.get(row['uk_apt'])
        b = partner.get(row['foreign_apt'])
        total = int(row['ty_t_pax'] or 0)
        if a in stations and b in stations and total and row['report_period'] == '2025':
            assert (a, b) not in flows
            flows[a, b] = (total, 'CAA')
assert flows['LHR', 'PRG'][0] == 444498
assert flows['LHR', 'JFK'][0] == 3220238
with (root / 'input/caa-airports-2025.csv').open(encoding='utf-8-sig', newline='') as source:
    for row in csv.DictReader(source):
        code = uk.get(row['rpt_apt_name'])
        if code in stations and row['this_period'] == '2025' and row['total_pax_tp']:
            stats[code] = [int(row['total_pax_tp']), 'CAA']

# BITRE, Domestic Aviation Activity 2025, tables 1 and 5, rounded to 100 people.
for line in '''MEL SYD 8121200
BNE SYD 4383000
BNE MEL 3646100
OOL SYD 2527700
ADL MEL 2395800
OOL MEL 2146900
MEL PER 2109200
ADL SYD 1904900
PER SYD 1749300
HBA MEL 1460500
BNE CNS 1313000
BNE PER 1140100
BNE TSV 990800
CBR MEL 979100
CNS SYD 927100
LST MEL 898100
CNS MEL 878100
ADL BNE 874900
HBA SYD 835100
BNE MKY 822800'''.splitlines():
    a, b, count = line.split()
    flows[a, b] = (int(count), 'BITRE')
for code, count in zip('SYD MEL BNE PER ADL OOL CNS HBA CBR MCY'.split(),
                       [25413900,24589500,17586800,9356100,7538600,5500200,4183300,2865400,2763800,1688600]):
    stats[code] = [count, 'BITRE']

# Sum the directional monthly T-100 segments exactly once per undirected pair.
sys.path.insert(0, str(root / 'input/.tools'))
import duckdb
flight_file = str(root / 'input/t100-2025.parquet')
connection = duckdb.connect()
assert connection.execute('SELECT count(DISTINCT MONTH) FROM read_parquet(?) WHERE YEAR = 2025', [flight_file]).fetchone()[0] == 12
us = connection.execute('''SELECT least(ORIGIN, DEST), greatest(ORIGIN, DEST), sum(PASSENGERS)::BIGINT
    FROM read_parquet(?) WHERE YEAR = 2025 AND ORIGIN <> DEST AND PASSENGERS > 0
    AND CLASS IN ('F', 'L') AND (ORIGIN_COUNTRY = 'US' OR DEST_COUNTRY = 'US') GROUP BY 1, 2''', [flight_file]).fetchall()
us_totals = defaultdict(int)
known = {tuple(sorted(pair)) for pair in flows}
for a, b, count in us:
    for code in (a, b):
        if code in stations and stations[code][7] == 'US':
            us_totals[code] += count
    if a in stations and b in stations and (a, b) not in known:
        flows[a, b] = (count, 'BTS')
stats.update({code: [count, 'BTS'] for code, count in us_totals.items()})

anac_file = root / 'input/anac-raw.csv'
def open_anac():
    if anac_file.exists() and (anac_file.stat().st_size == 362154443 or '--anac-complete' in sys.argv):
        return anac_file.open(encoding='utf-8-sig', newline='')
    if not anac_file.exists():
        return None
    chunks = []
    spans = []
    for label in ('tail', 'end'):
        header_file = root / f'input/anac-{label}.headers'
        part = root / f'input/anac-{label}.csv'
        if not header_file.exists() or not part.exists():
            return None
        match = re.search(r'Content-Range: bytes (\d+)-(\d+)/(\d+)', header_file.read_text(), re.IGNORECASE)
        if not match:
            return None
        start, end, size = map(int, match.groups())
        chunks.append(part.read_bytes())
        spans.append((start, start + len(chunks[-1]) - 1, size))
    if spans[0][1] + 1 != spans[1][0] or spans[0][2] != spans[1][2] or spans[1][1] != spans[1][2] - 1:
        return None
    with anac_file.open('rb') as raw:
        header = raw.readline() + raw.readline()
    remainder = b''.join(chunks).split(b'\n', 1)[1]
    return io.TextIOWrapper(io.BytesIO(header + remainder), encoding='utf-8-sig', newline='')


anac_source = open_anac()
if anac_source:
    anac = defaultdict(int)
    br_totals = defaultdict(int)
    months = set()
    last_year = 0
    with anac_source as source:
        next(source)
        for row in csv.DictReader(source, delimiter=';'):
            year = int(row['ANO'])
            assert year >= last_year, 'Unexpected year order in ANAC data'
            last_year = year
            if row['ANO'] != '2025' or row['GRUPO_DE_VOO'] not in {'REGULAR', 'NÃO REGULAR'}:
                continue
            months.add(int(row['MES']))
            a = station_by_icao.get(row['AEROPORTO_DE_ORIGEM_SIGLA'])
            b = station_by_icao.get(row['AEROPORTO_DE_DESTINO_SIGLA'])
            total = int(row['PASSAGEIROS_PAGOS'] or 0) + int(row['PASSAGEIROS_GRATIS'] or 0)
            for code in {a, b}:
                if code and stations[code][7] == 'BR':
                    br_totals[code] += total
            if a and b and a != b and total and 'BR' in (stations[a][7], stations[b][7]):
                anac[tuple(sorted((a, b)))] += total
    assert months == set(range(1, 13))
    known = {tuple(sorted(pair)) for pair in flows}
    for pair, total in anac.items():
        if pair not in known:
            flows[pair] = (total, 'ANAC')
    stats.update({code: [count, 'ANAC'] for code, count in br_totals.items() if count})

rows = [[a, b, *values] for (a, b), values in sorted(flows.items(), key=lambda item: (-item[1][0], item[0]))]
for name, data in [('flows', rows), ('traffic', stats)]:
    (root / f'src/data/{name}.json').write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8')
print(f'{len(rows)} measured airport pairs and {len(stats)} additional airport statistics')
