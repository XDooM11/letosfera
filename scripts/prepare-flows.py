"""Join named UK CAA international routes to verified IATA airport codes."""
import csv
import json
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
stations = {row[0] for row in json.loads((root / 'src/data/airports.json').read_text(encoding='utf-8'))}
flows = {}
with (root / 'input/caa-int-2025.csv').open(encoding='utf-8-sig', newline='') as source:
    for row in csv.DictReader(source):
        a = uk.get(row['uk_apt'])
        b = partner.get(row['foreign_apt'])
        total = int(row['ty_t_pax'] or 0)
        if a in stations and b in stations and total and row['report_period'] == '2025':
            assert (a, b) not in flows
            flows[a, b] = total
assert flows['LHR', 'PRG'] == 444498
assert flows['LHR', 'JFK'] == 3220238
rows = [[a, b, count] for (a, b), count in sorted(flows.items(), key=lambda item: -item[1])]
(root / 'src/data/flows.json').write_text(json.dumps(rows, separators=(',', ':')) + '\n', encoding='utf-8')
print(f'{len(rows)} international airport pairs')
