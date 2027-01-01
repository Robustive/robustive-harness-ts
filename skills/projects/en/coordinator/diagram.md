# View a diagram and fix its positions

The diagrams (`<usecase>.robustive.svg`) are in the diagrams folder of the contract folder. They hold an image and the position data. The source of truth for the contents (symbols and edges) is the definitions and the code. Do not rewrite diagram files by hand. Fix positions with the commands or the editor (the VS Code extension Robustive-diagram Editor: open the diagram file with "Open With…" and drag symbols from cell to cell); fixed positions survive regeneration with `update`. Fixing positions is also the coordinator's work.

## Steps

1. Read the symbols (id, kind, name, cell), the edges (id, label) and the warnings with `robustive show <diagram>` (`--json` for machine reading). Warnings come with hints on how to fix them.
2. Fix overlaps and layout warnings (far symbols, empty rows, crossing edges) with commands.
   - Move a symbol: `robustive move <diagram> '<symbol id>' <column>,<row>` (the cell is the symbol's top-left, counted from 0)
   - Move an edge label along its edge: `robustive label <diagram> '<edge id>' <t>` (0.2 to 0.8)
   - Change the side of a name: `robustive name <diagram> '<symbol id>' below|above|left|right`
   - Split or merge actors and end scenes: `robustive split <diagram> '<symbol id>'`, `robustive merge <diagram> '<symbol id>'`
3. When a symbol cannot be placed, the command leaves the file as it is, exits 1 and says why. Pick another cell.
4. When the whole diagram is too tangled to fix with commands, lay it out again with `robustive update --relayout` in the parent (this also discards positions people fixed; ask a person first).
5. Run `robustive show <diagram>` again and see whether the warnings went down. The fixing commands also report the warning counts before and after.
6. Run `robustive check` in the parent (differences in positions only are not counted).

## What to confirm

- No symbol overlaps its name (`show` and `check` report no overlaps).
- You have not rewritten diagram files by hand.
- You passed ids in single quotes (they contain Japanese and symbols).
