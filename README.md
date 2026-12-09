# LETosféra

[Veřejná aplikace](https://xdoom11.github.io/aeroatlas-acart/)

Interaktivní 3D globus přímých linek a detailů 4 134 letišť s ověřenými letištními statistikami. Projekt ACART, Katedra geoinformatiky PřF Univerzity Palackého v Olomouci.

## Spuštění

```bash
npm ci
npm run dev
```

Vývojový server má výchozí adresu `http://127.0.0.1:4173/`. Sestavení `npm run build` vytvoří statický výstup v `dist/`. Aplikace běží na GitHub Pages z větve `gh-pages`.

Celoobrazovkový globus při otevření ukáže londýnské Heathrow. Lze jej otáčet tažením nebo šipkami a přibližovat tlačítky nebo klávesami `+` a `−`. Výběr letiště otevře paprsky jeho dostupných spojení a informační panel. Žluté body označují letiště s dostupnou statistikou cestujících. Vyhledávání přijímá kódy a názvy letišť, měst a zemí. Přímý odkaz na letiště má tvar `?airport=PRG`. Panel Zdroje je vpravo nahoře.

- [Data a metodika spojení](docs/data-a-api.md)
- [Kartografický checklist a zhodnocení](docs/kartograficky-checklist.md)
