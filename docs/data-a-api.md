# Data a metodika spojení

## Toky cestujících za rok 2025

| Zdroj | Rozsah a zpracování | Dvojic po deduplikaci |
| --- | --- | ---: |
| [UK CAA](https://www.caa.co.uk/data-and-analysis/uk-aviation-market/airports/uk-airport-data/uk-airport-data-2025/annual-2025/) | Tabulka 12.1, mezinárodní spojení z a do Spojeného království, počet za oba směry. Vybrány dvojice s ověřeným přiřazením názvu ke kódu IATA. | 690 |
| [BTS T-100](https://www.transtats.bts.gov/DL_SelectFields.aspx?QO_fu146_anzr=Nv4+Pn44vr45&gnoyr_VQ=FJE) přes [AirportData](https://github.com/Unison-Consulting-Inc/AirportData) | Vnitrostátní a mezinárodní úseky s alespoň jedním koncem v USA. Součet počtu cestujících z obou směrů za všech 12 měsíců, služby F a L. | 16 339 |
| [ANAC](https://www.anac.gov.br/acesso-a-informacao/dados-abertos/areas-de-atuacao/voos-e-operacoes-aereas/dados-estatisticos-do-transporte-aereo/48-dados-estatisticos-do-transporte-aereo) | Úseky z a do Brazílie, včetně vnitrostátních. Součet platících i neplatících cestujících podle základních úseků, regulérní i neregulérní spoje. | 888 |
| [BITRE](https://www.bitre.gov.au/sites/default/files/documents/Domestic-Aviation-Activity-2025.pdf#page=9) | Dvacet nejvytíženějších australských vnitrostátních dvojic z tabulky 1. Publikované hodnoty jsou zaokrouhlené na stovky osob. | 20 |

Každá neuspořádaná dvojice se započítá jednou. Při překryvu se použije jediný zdroj v pořadí CAA, BITRE, BTS, ANAC. Jde o počty na přímých úsecích podle metodik jednotlivých poskytovatelů. U cesty s přestupem může jedna osoba vstoupit do více úseků. Celkový součet mezi zdroji proto nepředstavuje počet unikátních cestujících.

Výchozí světový pohled vybírá největší toky z každého zdroje, aby byly viditelné různé oblasti. Výběr letiště ukáže jeho úplný dostupný seznam, včetně stejně zobrazených konců domácích a mezinárodních spojení. Šířka plných stuh je lineární, 2,4 obrazového pixelu na milion osob. U vybraného oblouku se mění barva. Polohy oblouků jsou ortodromy vizuálně zvednuté nad kouli.

## Archivní síť a její omezení

[OpenFlights](https://openflights.org/data.php) · otevřená síť známých přímých spojů kolem června 2014, licence ODbL. `src/data/routes.json` je samostatně distribuovaná odvozená databáze pod stejnou licencí. Zahrnuty jsou přímé záznamy bez zastávky, jejichž starší letištní identifikátory IATA souhlasí a jejichž tehdejší a současné souřadnice se liší nejvýše o 25 km. Každý pár je uložený bez směru. Dvojice bez počtu z roku 2025 se v aplikaci kreslí přerušovaně. Databáze zahrnuje i spoje, které mohly mezitím zaniknout, a některé nové trasy v ní chybí.

Celkem je v síti 30 867 unikátních dvojic. Z toho 17 937 má známý počet cestujících za rok 2025 a 12 930 je doložených pouze archivem. Alespoň jedno spojení má 3 140 letišť. Alespoň jednu dvojici s počtem má 1 387 letišť ve 159 zemích a územích. Souhrnné roční počty letišť z [ACI](https://aci.aero/resources/data-center/) mají jinou granularitu než toky. Kompletní celosvětová vrstva za rok 2025 vyžaduje další publikované nebo licencované podklady s počty na dvojici letišť.

## Detaily a mapový podklad

- [OurAirports](https://ourairports.com/data/) · 4 134 aktivních letišť s pravidelnou dopravou a kódem IATA. K dispozici jsou souřadnice, země, název, nadmořská výška a odkazy, pokud je zdroj uvádí.
- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) · rok otevření z vlastnosti `P1619`. Vyřazeny byly rozporné záznamy a známé případy přidělení kódu jinému letišti. Vybraná letiště mají údaj převzatý z primárního zdroje a přímý odkaz u hodnoty.
- [ACI World 2025](https://aci.aero/2026/07/15/worlds-busiest-airports-atlanta-holds-asia-climbs-strong-demand-while-asia-pacific-growth-reshape-the-rankings/) · celkový počet cestujících u prvních 20 letišť žebříčku. Doplňují jej UK CAA, Letiště Praha, BTS, ANAC a australský BITRE. Popisky rozlišují celkovou statistiku, vykázané úseky a vnitrostátní provoz. Dostupná statistika je u 829 letišť.
- [Natural Earth](https://www.naturalearthdata.com/) · pevniny, hranice podle faktické správy a kotvy názvů států v měřítkové úrovni 1 : 50 000 000. České názvy se překládají podle kódu území. Kreslení zajišťují D3 Geo, TopoJSON a HTML Canvas.

Data jsou připravená předem a aplikace se sestavuje staticky. `scripts/prepare-network.py` očekává OurAirports `airports.csv`, OpenFlights `routes.dat` a `openflights-airports.dat`, Natural Earth `ne-50m-countries.geojson` a Wikidata export `wikidata-airport-openings.csv` se sloupci `airport,iata,opening`. `scripts/prepare-flows.py` používá DuckDB, britské tabulky 12.1 a 9, roční Parquet z AirportData a úplný soubor ANAC. Výsledek se uloží do `src/data/`, takže běžné sestavení data z internetu nestahuje.
