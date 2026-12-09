# Data a metodika spojení

## Přímé linky doložené v roce 2025

| Zdroj | Rozsah a zpracování | Dvojic po deduplikaci |
| --- | --- | ---: |
| [UK CAA](https://www.caa.co.uk/data-and-analysis/uk-aviation-market/airports/uk-airport-data/uk-airport-data-2025/annual-2025/) | Pravidelná mezinárodní spojení z tabulky 12.1 se spolehlivým přiřazením kódu IATA. | 623 |
| [BTS T-100](https://www.transtats.bts.gov/DL_SelectFields.aspx?QO_fu146_anzr=Nv4+Pn44vr45&gnoyr_VQ=FJE) přes [AirportData](https://github.com/Unison-Consulting-Inc/AirportData) | Úseky s alespoň jedním koncem v USA, pravidelná služba F s doloženým plánovaným odletem a cestujícími. Letištní statistiku tvoří součet úseků F a L. | 7 737 |
| [ANAC](https://www.anac.gov.br/acesso-a-informacao/dados-abertos/areas-de-atuacao/voos-e-operacoes-aereas/dados-estatisticos-do-transporte-aereo/48-dados-estatisticos-do-transporte-aereo) | Pravidelné úseky z a do Brazílie, včetně vnitrostátních. Letištní statistika zahrnuje pravidelné i nepravidelné vykázané úseky. | 720 |
| [BITRE](https://www.bitre.gov.au/sites/default/files/documents/Domestic-Aviation-Activity-2025.pdf#page=9) | Dvacet nejvytíženějších australských vnitrostátních dvojic z tabulky 1. Publikované hodnoty jsou zaokrouhlené na stovky osob. | 20 |

Každá neuspořádaná dvojice se započítá jednou. Při překryvu má přednost jediný zdroj v pořadí CAA, BITRE, BTS, ANAC. Publikovaná linková data obsahují dvojice letišť a jejich zdroj. Oblouk je ortodroma vizuálně zvednutá nad kouli. Všechny linky mají plnou žlutou čáru stejné výchozí šířky a vybranou linku zvýrazňuje silnější čára.

Výchozí pohled je zaměřen na Londýn–Heathrow. Každé letiště ukáže svůj dostupný seznam přímých spojení. Po výběru linky lze otevřít detail letiště na druhém konci.

## Archivní síť a její omezení

[OpenFlights](https://openflights.org/data.php) · otevřená síť známých přímých spojů kolem června 2014, licence ODbL. `src/data/routes.json` je samostatně distribuovaná odvozená databáze pod stejnou licencí. Zahrnuty jsou přímé záznamy bez zastávky, jejichž starší letištní identifikátory IATA souhlasí a jejichž tehdejší a současné souřadnice se liší nejvýše o 25 km. Každý pár je uložený bez směru. Historický původ je uvedený v detailu vybrané linky.

Celkem je v síti 22 438 unikátních dvojic. Z toho 9 100 je vykázaných v regionálních zdrojích za rok 2025 a 13 338 je doložených archivem. Alespoň jedno spojení má 3 077 letišť. Dostupnost letu je potřeba ověřit v aktuálním letovém řádu příslušného letiště či dopravce.

## Detaily a mapový podklad

- [OurAirports](https://ourairports.com/data/) · 4 134 aktivních letišť s pravidelnou dopravou a kódem IATA. K dispozici jsou souřadnice, země, název, nadmořská výška a odkazy, pokud je zdroj uvádí.
- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) · rok otevření z vlastnosti `P1619`. Vyřazeny byly rozporné záznamy a známé případy přidělení kódu jinému letišti. Vybraná letiště mají údaj převzatý z primárního zdroje a přímý odkaz u hodnoty.
- [ACI World 2025](https://aci.aero/2026/07/15/worlds-busiest-airports-atlanta-holds-asia-climbs-strong-demand-while-asia-pacific-growth-reshape-the-rankings/) · celkový počet cestujících u prvních 20 letišť žebříčku. Doplňují jej UK CAA, Letiště Praha, BTS, ANAC a australský BITRE. Širší pokrytí přidávají [Eurostat, avia_paoa](https://ec.europa.eu/eurostat/databrowser/view/avia_paoa/default/table), [Statistics Canada, 23-10-0253-01](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=2310025301), [CAAC](https://www.caac.gov.cn/PHONE/XXGK_17/XXGK/TJSJ/202602/t20260226_230119.html) a [japonské ministerstvo dopravy](https://www.mlit.go.jp/koku/15_bf_000185.html). Statistika za rok 2025 je dostupná u 1 461 letišť. Popisky rozlišují celkovou statistiku, vykázané úseky a vnitrostátní provoz.
- [Natural Earth](https://www.naturalearthdata.com/) · pevniny, hranice podle faktické správy a kotvy názvů států v měřítkové úrovni 1 : 50 000 000. České názvy se překládají podle kódu území. Kreslení zajišťují D3 Geo, TopoJSON a HTML Canvas.

Data jsou připravená předem a aplikace se sestavuje staticky. `scripts/prepare-network.py` očekává OurAirports `airports.csv`, OpenFlights `routes.dat` a `openflights-airports.dat`, Natural Earth `ne-50m-countries.geojson` a Wikidata export `wikidata-airport-openings.csv` se sloupci `airport,iata,opening`. `scripts/prepare-flows.py` používá DuckDB a openpyxl, britské tabulky 12.1 a 9, roční Parquet z AirportData, ANAC, export Eurostatu `eurostat-2025.json`, `statcan-airports.zip` a roční soubory `caac-2025.xlsx` a `mlit-2025.xlsx`. Běžné sestavení používá soubory v `src/data/`.
