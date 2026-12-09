"""Summarize passenger traffic in published 2025 regional datasets."""
import csv
import io
import json
import re
import sys
import zipfile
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
        total = int(row['ty_s_pax'] or 0)
        if a in stations and b in stations and total and row['report_period'] == '2025':
            assert (a, b) not in flows
            flows[a, b] = (total, 'CAA')
assert flows['LHR', 'PRG'][0] == 444498
assert flows['LHR', 'JFK'][0] == 3220201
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
us = connection.execute('''SELECT least(ORIGIN, DEST), greatest(ORIGIN, DEST), sum(PASSENGERS)::BIGINT,
    sum(CASE WHEN CLASS = 'F' AND DEPARTURES_SCHEDULED > 0 THEN PASSENGERS ELSE 0 END)::BIGINT
    FROM read_parquet(?) WHERE YEAR = 2025 AND ORIGIN <> DEST AND PASSENGERS > 0
    AND CLASS IN ('F', 'L') AND (ORIGIN_COUNTRY = 'US' OR DEST_COUNTRY = 'US') GROUP BY 1, 2''', [flight_file]).fetchall()
us_totals = defaultdict(int)
known = {tuple(sorted(pair)) for pair in flows}
for a, b, count, scheduled in us:
    for code in (a, b):
        if code in stations and stations[code][7] == 'US':
            us_totals[code] += count
    if scheduled and a in stations and b in stations and (a, b) not in known:
        flows[a, b] = (scheduled, 'BTS')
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
            if a and b and a != b and total and row['GRUPO_DE_VOO'] == 'REGULAR' and 'BR' in (stations[a][7], stations[b][7]):
                anac[tuple(sorted((a, b)))] += total
    assert months == set(range(1, 13))
    known = {tuple(sorted(pair)) for pair in flows}
    for pair, total in anac.items():
        if pair not in known:
            flows[pair] = (total, 'ANAC')
    stats.update({code: [count, 'ANAC'] for code, count in br_totals.items() if count})

eurostat = json.loads((root / 'input/eurostat-2025.json').read_text(encoding='utf-8'))
dimension = 'rep_airp'
assert all(size == 1 for name, size in zip(eurostat['id'], eurostat['size']) if name != dimension)
for name, code in [('time', '2025'), ('freq', 'A'), ('unit', 'PAS'), ('schedule', 'TOTAL'), ('tra_meas', 'PAS_CRD'), ('tra_cov', 'TOTAL')]:
    assert list(eurostat['dimension'][name]['category']['index']) == [code]
assert eurostat['value']
for region, index in eurostat['dimension'][dimension]['category']['index'].items():
    station = station_by_icao.get(region.rsplit('_', 1)[-1])
    value = eurostat['value'].get(str(index))
    if station and value and not stats.get(station):
        stats[station] = [int(value), 'EUROSTAT']

canada = dict(line.split('|') for line in '''Deer Lake, Newfoundland and Labrador|YDF
Gander International, Newfoundland and Labrador|YQX
St John's International, Newfoundland and Labrador|YYT
Halifax/Robert L Stanfield International, Nova Scotia|YHZ
Sydney, Nova Scotia|YQY
Fredericton International, New Brunswick|YFC
Moncton/Greater Moncton International, New Brunswick|YQM
Saint John, New Brunswick|YSJ
Bagotville, Quebec|YBG
Baie-Comeau, Quebec|YBC
Îles-de-la-Madeleine, Quebec|YGR
Lourdes-de-Blanc-Sablon, Quebec|YBX
Mont-Joli, Quebec|YYY
Montréal/Pierre Elliott Trudeau International, Quebec|YUL
Montréal (St-Hubert)/Montréal Metropolitan, Quebec|YHU
Québec/Jean Lesage International, Quebec|YQB
Rouyn-Noranda, Quebec|YUY
Sept-Îles, Quebec|YZV
Val-d'Or, Quebec|YVO
Deer Lake, Ontario|YVZ
Fort Albany, Ontario|YFA
Hamilton, Ontario|YHM
Kashechewan, Ontario|ZKE
London, Ontario|YXU
North Spirit Lake, Ontario|YNO
Ottawa/Macdonald-Cartier International, Ontario|YOW
Pickle Lake, Ontario|YPL
Pikangikum, Ontario|YPM
Poplar Hill, Ontario|YHP
Red Lake, Ontario|YRL
Round Lake-Weagamow Lake, Ontario|ZRJ
Sachigo Lake, Ontario|ZPB
Sioux Lookout, Ontario|YXL
Sudbury, Ontario|YSB
Thunder Bay, Ontario|YQT
Timmins, Ontario|YTS
Toronto/Lester B Pearson International, Ontario|YYZ
Windsor, Ontario|YQG
Churchill, Manitoba|YYQ
Winnipeg/James Armstrong Richardson International, Manitoba|YWG
Regina International, Saskatchewan|YQR
Saskatoon/John G Diefenbaker International, Saskatchewan|YXE
Calgary International, Alberta|YYC
Edmonton International, Alberta|YEG
Fort MacKay/Firebag, Alberta|YFI
Fort McMurray, Alberta|YMM
Abbotsford, British Columbia|YXX
Comox, British Columbia|YQQ
Kamloops, British Columbia|YKA
Kelowna, British Columbia|YLW
Masset, British Columbia|ZMT
Nanaimo, British Columbia|YCD
Prince George, British Columbia|YXS
Terrace, British Columbia|YXT
Vancouver International, British Columbia|YVR
Victoria International, British Columbia|YYJ
Hay River, Northwest Territories|YHY
Inuvik/Mike Zubko, Northwest Territories|YEV
Ulukhakot/Holman, Northwest Territories|YHI
Yellowknife, Northwest Territories|YZF
Rankin Inlet, Nunavut|YRT
Resolute Bay, Nunavut|YRB'''.splitlines())
with zipfile.ZipFile(root / 'input/statcan-airports.zip') as archive:
    with io.TextIOWrapper(archive.open('23100253.csv'), encoding='utf-8-sig', newline='') as source:
        for row in csv.DictReader(source):
            code = canada.get(row['GEO'])
            if code in stations and stations[code][7] == 'CA' and row['REF_DATE'] == '2025' and row['Air passenger traffic'] == 'Total, passengers enplaned and deplaned' and row['VALUE']:
                stats[code] = [int(row['VALUE']), 'STATCAN']

import openpyxl

china = dict(line.split('|') for line in '''上海/浦东|PVG
广州/白云|CAN
北京/首都|PEK
深圳/宝安|SZX
成都/天府|TFU
北京/大兴|PKX
杭州/萧山|HGH
上海/虹桥|SHA
重庆/江北|CKG
昆明/长水|KMG
西安/咸阳|XIY
成都/双流|CTU
南京/禄口|NKG
武汉/天河|WUH
长沙/黄花|CSX
厦门/高崎|XMN
郑州/新郑|CGO
乌鲁木齐/天山|URC
青岛/胶东|TAO
海口/美兰|HAK
沈阳/桃仙|SHE
哈尔滨/太平|HRB
贵阳/龙洞堡|KWE
三亚/凤凰|SYX
济南/遥墙|TNA
天津/滨海|TSN
大连/周水子|DLC
长春/龙嘉|CGQ
兰州/中川|LHW
宁波/栎社|NGB
福州/长乐|FOC
太原/武宿|TYN
南宁/吴圩|NNG
珠海/金湾|ZUH
温州/龙湾|WNZ
呼和浩特/白塔|HET
合肥/新桥|HFE
石家庄/正定|SJW
南昌/昌北|KHN
无锡/硕放|WUX
揭阳/潮汕|SWA
银川/河东|INC
泉州/晋江|JJN
丽江/三义|LJG
烟台/蓬莱|YNT
西宁/曹家堡|XNN
西双版纳/嘎洒|JHG
桂林/两江|KWL
拉萨/贡嘎|LXA
喀什/徕宁|KHG
常州/奔牛|CZX
扬州/泰州|YTY
南通/兴东|NTG
徐州/观音|XUZ
大理/凤仪|DLU
义乌|YIW
伊犁/伊宁|YIN
宜昌/三峡|YIH
惠州/平潭|HUZ
绵阳/南郊|MIG
呼伦贝尔/海拉尔|HLD
鄂尔多斯/伊金霍洛|DSN
湛江/吴川|ZHA
榆林/榆阳|UYN
德宏/芒市|LUM
库尔勒/梨城|KRL
北海/福成|BHY
威海/大水泊|WEH
舟山/普陀山|HSN
运城/盐湖|YCU
阿克苏/红旗坡|AKU
临沂/启阳|LYI
台州/路桥|HYN
泸州/云龙|LZO
赣州/黄金|KOW
宜宾/五粮液|YBP
张家界/荷花|DYG
盐城/南洋|YNZ
淮安/涟水|HIA
包头/东河|BAV
恩施/许家坪|ENH
和田/昆冈|HTN
赤峰/玉龙|CIF
襄阳/刘集|XFN
连云港/花果山|LYG
十堰/武当山|WDS
济宁/大安|JNG
兴义/万峰林|ACX
佛山/沙堤|FUO
遵义/新舟|ZYI
延吉/朝阳川|YNJ
通辽|TGO
东营/胜利|DOY
敦煌/莫高|DNH
嘉峪关/酒泉|JGN'''.splitlines())
japan = dict(line.split('|') for line in '''東京国際|HND
成田国際|NRT
関西国際|KIX
福岡|FUK
新千歳|CTS
那覇|OKA
大阪国際|ITM
中部国際|NGO
鹿児島|KOJ
神戸|UKB
仙台|SDJ
熊本|KMJ
宮崎|KMI
松山|MYJ
長崎|NGS
広島|HIJ
石垣|ISG
高松|TAK
宮古|MMY
函館|HKD
大分|OIT
高知|KCZ
小松|KMQ
岡山|OKJ
青森|AOJ
秋田|AXT
北九州|KKJ
旭川|AKJ
新潟|KIJ
出雲|IZO
徳島|TKS
名古屋|NKM
山口宇部|UBJ
奄美|ASJ
女満別|MMB
百里|IBR
釧路|KUH
美保|YGJ
静岡|FSZ
帯広|OBO
佐賀|HSG
札幌|OKD
岩国|IWK
花巻|HNA
下地島|SHI
鳥取|TTJ
富山|TOY
三沢|MSJ
庄内|SYO
山形|GAJ
福島|FKS
松本|MMJ
南紀白浜|SHM
対馬|TSJ
中標津|SHB
久米島|UEO
八丈島|HAC
屋久島|KUM
大館能代|ONJ
徳之島|TKN
稚内|WKJ
福江|FUJ
石見|IWJ
能登|NTQ
与那国|OGN
種子島|TNE
沖永良部|OKE
調布|RJTF
与論|RNJ
喜界|KKX
隠岐|OKI
紋別|MBE
利尻|RIS
多良間|TRA
但馬|TJH
南大東|MMD
天草|AXJ
新島|RJAN
壱岐|IKI
三宅島|MYE
神津島|RJAZ
大島|OIM
北大東|KTD
奥尻|OIR
波照間|HTR
粟国|AGJ
伊江島|IEJ
慶良間|KJP
福井|FKJ'''.splitlines())
with (root / 'input/caac-2025.xlsx').open('rb') as binary:
    workbook = openpyxl.load_workbook(binary, read_only=True, data_only=True)
    records = list(workbook.worksheets[0].values)
    assert records[1][6] == '从2025-01-01到2025-12-31'
    for row in records[5:]:
        code = china.get(row[0])
        if code in stations and stations[code][7] == 'CN' and isinstance(row[2], int) and row[2] > 0:
            stats[code] = [row[2], 'CAAC']
    workbook.close()
with (root / 'input/mlit-2025.xlsx').open('rb') as binary:
    workbook = openpyxl.load_workbook(binary, read_only=True, data_only=True)
    for row in workbook['〇旅客（暦年）'].values:
        match = japan.get(row[2])
        code = station_by_icao.get(match) if match and len(match) == 4 else match
        if code in stations and stations[code][7] == 'JP' and isinstance(row[3], int) and row[3] > 0:
            stats[code] = [row[3], 'MLIT']
    workbook.close()

rows = [[a, b, source] for (a, b), (_, source) in sorted(flows.items())]
for name, data in [('reported-routes', rows), ('traffic', stats)]:
    (root / f'src/data/{name}.json').write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8')
print(f'{len(rows)} reported airport pairs and {len(stats)} additional airport statistics')
