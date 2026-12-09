# LETosféra

[Veřejná aplikace](https://xdoom11.github.io/aeroatlas-acart/)

Interaktivní 3D globus se sítí přímých spojení, stuhami počtů cestujících za rok 2025 a detaily 4 134 letišť. Projekt ACART, Katedra geoinformatiky PřF Univerzity Palackého v Olomouci.

## Spuštění

```bash
npm ci
npm run dev
```

Vývojový server má výchozí adresu `http://127.0.0.1:4173/`. Sestavení `npm run build` vytvoří statický výstup v `dist/`. Aplikace běží na GitHub Pages z větve `gh-pages`.

Globus lze otáčet tažením nebo šipkami, přibližovat tlačítky nebo klávesami `+` a `−`. Výběr letiště otevře paprsky jeho dostupných spojení a informační panel. Vyhledávání přijímá kódy a názvy letišť, měst a zemí. Přímý odkaz na letiště má tvar `?airport=PRG`. Zdroje a vykreslovací technologie jsou uvedené vpravo dole na globu.

- [Data a metodika spojení](docs/data-a-api.md)
- [Kartografický checklist a zhodnocení](docs/kartograficky-checklist.md)
