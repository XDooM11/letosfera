# Letový horizont

[Veřejná aplikace](https://xdoom11.github.io/aeroatlas-acart/)

Interaktivní 3D globus s leteckými spojeními, časově označenými polohami letadel a finálními žebříčky osobní a nákladní dopravy za rok 2025. Projekt ACART, Katedra geoinformatiky PřF Univerzity Palackého v Olomouci.

## Spuštění

```bash
npm ci
npm run dev
```

Vývojový server má výchozí adresu `http://127.0.0.1:4173/`. Sestavení `npm run build` vytvoří statický výstup v `dist/`. Aplikace běží na GitHub Pages z větve `gh-pages`.

Globus lze otáčet tažením nebo šipkami, přibližovat tlačítky nebo klávesami `+` a `−`. Vyhledávání přijímá kódy a názvy letišť i volací znaky z posledního snímku. Režimy Trasy, Letadla, Cestující a Náklad používají stejný 3D globus a vlastní legendy.

- [Data, letové API a aktualizace](docs/data-a-api.md)
- [Kartografický checklist a zhodnocení](docs/kartograficky-checklist.md)
