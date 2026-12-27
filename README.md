# Moon Sweepers 1.1.2 Field Notes

Unofficial fan notes for [Moon Sweepers](https://store.steampowered.com/app/5335510/) after Update 1.1: the production chain, the numbers that are known, each tagged with its source, belt marks, vehicles, modes, prices by difficulty, and what each patch changed.

Data is for game version **1.1.2** (Steam build 27596448, released 2026-12-22), checked 2026-12-26.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page. One file, no dependencies, works offline and on GitHub Pages. |
| `data.js` | The whole dataset. Edit this to update the page. |
| `planner.js` | The factory planner: a canvas of machines, splitters, mergers and belts. `node planner.js` runs its self-check. |
| `tools/extract_metadata.py` | Reads constants and text from your own copy of the game. |

To view it, open `index.html` in a browser. To host it, enable GitHub Pages for the repository root.

## Where the numbers come from

Every value on the page carries one of five tags.

- **Official**: DragDrop Games' Steam patch notes, 1.0.6 to 1.1.2.
- **Game data**: a constant read from the 1.1.2 game files.
- **Game text**: an in-game description or help line in the 1.1.2 game files.
- **Computed**: arithmetic on the values above.
- **Community**: figures from player-written guides that agree with each other. Used for machine cycle times, prices, power and sell prices, which the game files do not expose.

The reader is checked against values the studio has published. Capsule catcher capacity, the 80% rule, the 100 m catcher group and the 90,000 capsule cap all match.

Values with no source are listed as unknown on the page. They are not estimated.

## Updating after a patch

```bash
python tools/extract_metadata.py "<game folder>/MoonSweepers_Data/il2cpp_data/Metadata/global-metadata.dat" out
```

This writes `out/literals.txt` and `out/constants.tsv` from your own install. Compare them with `data.js`, change what moved, and bump the version in `meta`. The script fails its self-check if a game update changes the file layout.

The extracted dumps are not part of this repository. Only individual facts are.

## Disclaimer

Not affiliated with, endorsed by or sponsored by DragDrop Games. Moon Sweepers belongs to its owners. No game art is used.
