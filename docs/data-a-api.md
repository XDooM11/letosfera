# Data, letové API a aktualizace

## Letadla

[adsb.lol](https://www.adsb.lol/docs/open-data/api) poskytuje polohy a další parametry z komunitní sítě ADS-B pod licencí [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Poskytovatel uvádí 500 požadavků denně na IP bez klíče a stav 429 při vyčerpání. `scripts/update-flights.mjs` snímá osm oblastí v okruhu 250 námořních mil: střední Evropu, východ a západ USA, východní a jihovýchodní Asii, Perský záliv, část Brazílie a jihovýchod Austrálie. Zobrazují se pozorování s čerstvou známou polohou, použitelným volacím znakem a výškou nad 1 500 stop. Úplnost závisí na pokrytí přijímači. Volací znak není letový řád a neposkytuje spolehlivě cílové letiště.

Aktualizace se spouští v GitHub Actions dvakrát za hodinu. Osm oblastí znamená nejvýše 384 dotazů za den. Výstup se publikuje samostatně jako databáze pozorování `flight-snapshots/flights.json` pod ODbL 1.0. Frontend načítá poslední zveřejněný snímek a uvádí čas v pásmu Europe/Prague. U snímku staršího než 75 minut zobrazuje označení Archivní snímek. Při výpadku má k dispozici snímek z vydání aplikace. GitHub může plánované spuštění zpozdit.

Při zkoušce vracel endpoint adsb.lol data ze serveru, bez hlavičky CORS pro původ GitHub Pages. Proto se data získávají serverově bez plošného dotazování od každého návštěvníka. [OpenSky](https://opensky-network.org/about/terms-of-use) vyžaduje pro veřejnou provozní integraci předchozí písemnou dohodu. [Flightradar24](https://fr24api.flightradar24.com/docs/getting-started) používá klíč a kreditní tarify. [Airplanes.live](https://airplanes.live/api-docs/) dokumentuje API klíč a testovaný anonymní endpoint vrátil 403.

Husté skupiny se slučují v obrazovkové mřížce. Číslo je počet pozorování ve shluku. Po kliknutí se globus přiblíží a seznam nabídne jednotlivá letadla. Letadla mimo vzorkované oblasti lze sledovat v samostatné živé mapě poskytovatele. Častá aktualizace na vyžádání podle aktuálního výřezu by vyžadovala serverový endpoint s mezipamětí a odpovídající kvótu od poskytovatele.

## Trasy a statistiky

- [OpenFlights](https://openflights.org/data.php) · vybraná přímá spojení z archivní síťové databáze s referencí k červnu 2014, licence ODbL. `src/data/routes.json` je samostatně distribuovaná odvozená databáze pod stejnou licencí. Výběr upřednostňuje vazby mezi mezikontinentálními uzly, včetně Prahy, a používá páry bez směru. Historický Istanbul Atatürk byl vyloučen kvůli přidělení kódu IST dnešnímu letišti.
- [ACI World 2025](https://aci.aero/2026/07/15/worlds-busiest-airports-atlanta-holds-asia-climbs-strong-demand-while-asia-pacific-growth-reshape-the-rankings/) · dva finální žebříčky po 20 letištích. Náklad je naložené a vyložené zboží a pošta v metrických tunách. Údaj o cestujících zahrnuje nastupující a vystupující osoby a přímý tranzit počítá jednou.
- [OurAirports](https://ourairports.com/data/) · souřadnice, názvy a kódy, snímek z 9. 12. 2026. Výběr aktivních letišť s pravidelnou dopravou a kódem IATA. [Natural Earth](https://www.naturalearthdata.com/) · generalizovaný podklad v měřítkové úrovni 1 : 110 000 000.
- [UK Civil Aviation Authority](https://www.caa.co.uk/data-and-analysis/uk-aviation-market/airports/uk-airport-data/uk-airport-data-2025/annual-2025/) · mezinárodní dvojice letišť, tabulka 12.1, rok 2025, sloupec `ty_t_pax` za oba směry. Zpracovaný výřez zahrnuje pouze dvojice s ověřeným přiřazením obou letišť ke kódům IATA. Stuhy mají lineární šířku 6 pixelů na milion cestujících. Výchozí zobrazení vybírá 42 největších toků, po výběru letiště zobrazuje všechny jeho dostupné dvojice. Pro reprodukci uložte tabulku jako `input/caa-int-2025.csv` a spusťte `python scripts/prepare-flows.py`.

Pro obnovu referenčních dat uložte zdrojový `airports.csv` z OurAirports a `routes.dat` z OpenFlights do `input/`, spusťte `python scripts/prepare-network.py` a sestavte aplikaci. `node scripts/update-flights.mjs` vytvoří nový záložní snímek pro veřejné sestavení.
