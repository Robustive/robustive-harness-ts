# View a diagram, and fix positions

A diagram (`<usecase>.robustive.svg`) holds a picture and the position data. The definitions and the code are the source of truth for its contents (symbols and edges). Do not rewrite a diagram file by hand. Fix positions with the commands, or with the editor (the VS Code extension Robustive-diagram Editor: open the diagram file with "Open With…" and drag symbols from cell to cell). Positions fixed this way survive regenerating with `update`.

## Steps

1. Read the symbols (id, kind, name, cell), the edges (id, label) and the warnings with `robustive show <diagram>` (`--json` for a machine-readable form). The warnings come with hints for fixing them.
2. Fix overlaps and layout warnings (distant symbols, empty rows, crossing edges) with the commands.
   - Move a symbol: `robustive move <diagram> '<symbol id>' <column>,<row>` (the cell is the symbol's top-left cell, counted from 0)
   - Move an edge's label along the edge: `robustive label <diagram> '<edge id>' <t>` (0.2 to 0.8)
   - Change the side of a name: `robustive name <diagram> '<symbol id>' below|above|left|right`
   - Split or merge actors and end scenes: `robustive split <diagram> '<symbol id>'`, `robustive merge <diagram> '<symbol id>'`
3. When a symbol cannot be placed, the command leaves the file as it is, says why, and exits 1. Pick another cell.
4. When the whole diagram is too tangled to fix with the commands, lay it out again with `robustive update --relayout` (this also discards positions people fixed; ask a person first).
5. Run `robustive show <diagram>` again and see whether the warnings went down. The fixing commands also print the warning count before and after.
6. Run `robustive check` (differences in positions alone are not differences).

## What to confirm

- No symbol overlaps another symbol or its name (`show` and `check` report no overlaps).
- The diagram files were not rewritten by hand.
- Ids were passed in single quotes (they contain non-ASCII text and symbols).
