# Aeroatlas · světová letiště

Interaktivní atlas světových letišť a jejich osobní dopravy. Aplikace spojuje katalog 6 148 letišť se světovými žebříčky ACI za roky 2012 a 2025.

Projekt vznikl v předmětu ACART na Katedře geoinformatiky PřF Univerzity Palackého v Olomouci.

[Veřejná aplikace na GitHub Pages](https://xdoom11.github.io/aeroatlas-acart/)

## Spuštění

Vyžaduje Node.js 22 nebo novější. Výsledný web je statický a lze jej provozovat i v podadresáři.

```bash
npm ci
npm run dev
```

Vývojový server vypíše místní adresu, výchozí je `http://127.0.0.1:4173/`. Samostatné sestavení `npm run build` vytvoří složku `dist/`.

## Jak atlas používat

- **Mapa** zobrazuje letiště a roční objem dopravy. Kontinent, kategorie a čtyři nezávislé vrstvy mění zobrazení. Přiblížení funguje kolečkem, gestem a tlačítky. Klávesy `+`, `−`, šipky a `Home` fungují po přesunutí klávesového fokusu do mapy.
- **Vyhledávání** najde letiště podle názvu, města, země, IATA a ICAO. Lomítko přesune fokus do vyhledávacího pole. V mapě se otevře detail, v porovnání se vybrané letiště přidá do výběru.
- **Žebříčky** ukazují světové pořadí podle ACI. Kontinentální filtr zachovává původní světové pořadí. Tlačítko CSV exportuje právě vybraný rok a kontinent.
- **Porovnání** ukáže maximálně dvě letiště, obě roční statistiky, parametry drah a ortodromickou vzdálenost na kouli. Spojnici lze zobrazit v mapě. Výběr, filtry a viditelné vrstvy jsou součástí adresy stránky.

## Technologie

HTML, CSS a JavaScript bez aplikačního frameworku. D3 Geo poskytuje projekci Equal Earth a práci se sférickou geometrií. D3 Zoom zajišťuje interakce s mapou. TopoJSON Client načítá vektorový podklad. SVG vykresluje geometrii podkladu a Canvas symboly s popisky. esbuild připravuje vše pro statický hosting. Písma Inter a IBM Plex Mono se servírují z vlastních statických souborů.

## Dokumentace

- [Data, příprava a API](docs/data-a-api.md)
- [Kartografický checklist a zhodnocení](docs/kartograficky-checklist.md)
