# Atlas Club

Atlas Club is a geography game for kids.

## Run the game

1. Open the `CountriesQuiz` folder.
2. Double-click [`index.html`](index.html) to open it in your browser.
3. Click or tap Brazil on the map to play the first round.

The game works offline in a modern browser with no installation or build step.

Use **日本語** in the header to switch to Japanese, or **English** to switch back. You can change languages during a round. The quiz keeps your progress, and the browser remembers your language choice when storage is available.

### Optional local server

With Python 3 installed, run this command from the `CountriesQuiz` folder.

```sh
python3 -m http.server --bind 127.0.0.1 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser. Press Ctrl+C in the terminal when you want to stop the server.

## How to play

Each quiz has ten countries. Choose a country on the map to earn a point and see its capital and population. A hint highlights the continent. Skipping reveals the answer and its facts. The first quiz starts with ten familiar countries, and **Play again** draws a new set from 193 countries.

After a wrong guess, an arrow points toward the answer using one of eight compass directions. Short, medium, and long arrows mean close, mid-distance, and far on the map.

Use the zoom buttons and drag to look around. With a keyboard, Tab into the map, use the arrow keys to move between countries, and press Enter or Space to choose.

## Data sources

- The map uses [Natural Earth’s 1:50m Admin 0 country boundaries, version 5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson), projected with [D3 Geo](https://github.com/d3/d3-geo).
- Population figures are from the [World Bank’s 2024 World Development Indicators](https://data.worldbank.org/indicator/SP.POP.TOTL) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The game shows the year with each figure.
- Country names and capitals in `assets/atlas.js` are adapted from [Countries](https://github.com/mledoze/countries) under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
- Japanese place names are adapted from Natural Earth country boundaries and [Populated Places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/), plus references from [Japan’s Ministry of Foreign Affairs](https://www.mofa.go.jp/mofaj/area/index.html). A subset of [Noto Sans JP](https://fonts.google.com/noto/specimen/Noto+Sans+JP) keeps the Japanese text available offline.
- Flags are from [flag-icons](https://github.com/lipis/flag-icons). Font and flag licenses are included in `assets/`.
