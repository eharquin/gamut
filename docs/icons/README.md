# Interface icons

Each `<name>.gamut.json` is the GAMUT graph of one interface icon (#542), on a
16 × 16 grid, one stroke width, round caps. `npm run icons:generate` evaluates
the graphs and writes `src/components/icons/iconGeometry.ts`; a test checks
that the code matches the graphs. The interface draws the icons 1.5 times
their grid, 24 px.

The icons were chosen, one by one, from three independent sets drawn as GAMUT
graphs (open a set with `https://eharquin.github.io/gamut/#gist=<id>`):

| Set | Gist | Icons taken |
| --- | --- | --- |
| A, *Ruler, compass and point* | `6a5066a6ca0c157566d5e425185f0628` | settings |
| B, *Ruler and compass* | `168915fda550318d4a832f203dfdd9e5` | add, canvas-options, collapse-panel, copy-link, delete, hidden, hide-canvas, home-view, more, panel-options, pause, play, redo, undo, view-locked, visible, zoom-in, zoom-out |
| C, *Figures of the plane* | `cd22dc6390e1304fb80bd1f305005995` | library-closed, library-open (its folder-closed and folder-open) |

Each graph keeps the construction of its set; the README of each gist gives
its rules.
