# Data, příprava a API

## Audit dodaného souboru

V pracovní složce byl `locations.csv`, uložený pro reprodukci jako [`input/locations-2012.csv`](../input/locations-2012.csv). Obsahuje 25 řádků, pořadí 1–25, název letiště, město, zemi, desetinnou délku a šířku, počet cestujících v milionech a dva sloupce odkazů na obrázky. Pořadí, souřadnice, názvy a počty jsou vyplněny u všech řádků. Singapur má prázdnou zemi a Peking chybějící miniaturu. Odkazy používají HTTP, některé sloupce s obrázky mají prohozené rozlišení. Aplikace tyto obrázky nepřebírá. V souboru chybí referenční rok, kódy a přímá citace.

Hodnoty a pořadí odpovídají žebříčku ACI pro rok 2012. Použity jsou přesné počty z ročenky. Největší rozpor byl u Madridu, kde CSV uvádí 47,18 mil. a ročenka 45 175 501 cestujících. Ověření prostorového spojení kontroluje, že původní a katalogový bod všech 25 letišť leží do 15 km od sebe. Istanbul Atatürk (`LTBA`, dnes v katalogu `ISL`) a Istanbul Airport (`LTFM`, `IST`) se vedou samostatně. [Ročenka Port Authority, kapitola 2.1.2](https://www.portauthoritybuilds.com/content/dam/airports/statistics/statistics-general-info/annual-atr/ATR2012.pdf#page=33)

## Produkční datové zdroje

| Zdroj | Rozsah a omezení |
| --- | --- |
| [OurAirports](https://ourairports.com/data/) | Staženo 9. 12. 2026. Z 86 502 záznamů vybráno 6 148 letišť ve 237 zemích a územích, z toho 4 136 s příznakem pravidelné dopravy. 4 108 středních, 1 173 velkých a 867 malých letišť. Jde o komunitní data ve veřejné doméně. |
| [ACI World 2025](https://aci.aero/2026/07/15/worlds-busiest-airports-atlanta-holds-asia-climbs-strong-demand-while-asia-pacific-growth-reshape-the-rankings/) | Finálních 20 nejrušnějších letišť v kalendářním roce 2025, publikováno 15. 7. 2026. Nastupující a vystupující cestující, přímý tranzit je započten jednou. |
| [ACI 2012 / Port Authority](https://www.portauthoritybuilds.com/content/dam/airports/statistics/statistics-general-info/annual-atr/ATR2012.pdf#page=33) | Použito prvních 25 položek, které zastupuje dodané CSV. Pro oba roky je dostupných 15 stejných fyzických letišť. |
| [Natural Earth](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/), [world-atlas 2.0.2](https://github.com/topojson/world-atlas) | Vektorový světový podklad v měřítkové úrovni 1 : 110 000 000. Natural Earth zobrazuje hranice podle faktické správy. |

V katalogu chybí IATA u 812 letišť, ICAO u 660, obec u 181 a nadmořská výška u 201. Vyhledávání používá dostupné kódy, názvy, obce a země. Kód země je katalogové přiřazení a může zahrnovat i samostatně evidovaná území. Hodnoty se zobrazují pouze tam, kde existují. Příznak pravidelné dopravy popisuje stav katalogu. Počet drah vychází ze záznamů, u nichž zdroj neuvádí uzavření. Vybraná letiště mají v katalogu 7 935 takových drah. Schéma používá pouze dráhy s oběma publikovanými konci. Údaje slouží k tematickému prohlížení.

## Obnova katalogu

Stažené nezpracované soubory `airports.csv`, `runways.csv` a `countries.csv` lze získat z [OurAirports Open Data](https://ourairports.com/data/) a uložit do `input/`. Odvozená data jsou ve zdrojovém repozitáři, takže sestavení aplikace nepotřebuje přístup k těmto službám. Příprava používá pouze standardní knihovnu Pythonu.

```bash
python scripts/prepare-data.py --snapshot 2026-12-09
npm run build
```

Při obnově nahraďte datum datem stažení. Udržovaný [`input/traffic.csv`](../input/traffic.csv) spojuje roční hodnoty přes identifikátor fyzického letiště OurAirports. Souřadnice se ověřují v rozsahu WGS 84, délka a výška se převádějí ze stop na metry, chybějící hodnoty se ukládají jako `null`. Příprava kontroluje úplnost spojení žebříčků a zachování pořadí.

## Aktuální provoz

| Poskytovatel | Možnosti a podmínky ověřené k 9. 12. 2026 |
| --- | --- |
| [Flightradar24 API](https://fr24api.flightradar24.com/docs/getting-started) | Oficiální API vyžaduje klíč a samostatný plán. Běžný tarif Explorer uvádí 9 USD/měsíc, 30 000 kreditů, 10 dotazů/min. a 30 dnů historie. Účtování závisí na endpointu a může se počítat za vrácený let. Sandbox je určen k ověření integrace. [Kredity](https://fr24api.flightradar24.com/docs/credit-overview/) a [tarify](https://fr24api.flightradar24.com/subscriptions-and-credits). |
| [OpenSky Network](https://openskynetwork.github.io/opensky-api/rest.html) | Nabízí polohové vektory, stopy a odvozené záznamy o příletech či odletech. Pro přihlášené klienty používá OAuth2 client credentials. Anonymní tarif uvádí 400 kreditů denně na příslušnou skupinu endpointů, globální dotaz na polohové vektory stojí čtyři kredity. Pro provozní integraci je nutná předchozí písemná dohoda. [Podmínky](https://opensky-network.org/about/terms-of-use). |
| [Aviationstack](https://aviationstack.com/pricing) | Bezplatný plán uvádí 100 požadavků měsíčně pro osobní použití. Letové řády, historie a komerční licence jsou v placených plánech. |

Nasazený atlas má statistiky a geografická data uložená lokálně. V detailu letišť s pravidelnou dopravou a kódem IATA je odkaz na veřejnou stránku Flightradar24, kde se dostupnost údajů řídí pravidly poskytovatele. Případná přímá integrace by vyžadovala odpovídající licenci, uložení klíče mimo prohlížeč, mezipaměť a omezení spotřeby kreditů.
