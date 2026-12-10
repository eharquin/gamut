# GAMUT

**Geometric Algebra Multivector Unveiling Tool**

GAMUT (**Geometric Algebra Multivector Unveiling Tool**) is a browser-based
environment for writing multivector expressions and turning them into
interactive geometric constructions. It is developed as part of PhD research
and is intended for geometric-algebra research, exploration, and learning.

> **Project status:** Release `0.6.8` shares graphs and whole projects
> through GitHub Gists, with short `#gist=` links, and lets the owner of a
> gist edit its project from the application. It builds on `0.6.0`,
> which re-evaluates only what a change reaches and adds colors to the
> language, and on the expression language, library, folders and VGA(2) and
> PGA(2) workflows of earlier releases, whose documents it migrates.

[Open the public application](https://eharquin.github.io/gamut/)

## About the name

The word *gamut* comes from Medieval Latin *gamma ut*, the name of the lowest
note in the medieval musical system. It later came to mean the full range of
something. GAMUT aims to reveal the full range of geometric objects encoded by
multivectors and make their abstract language visible and learnable.

Source: [Oxford Learner's Dictionaries — gamut](https://www.oxfordlearnersdictionaries.com/definition/english/the-gamut).

## Current capabilities

- Write named scalar and multivector expressions with dependencies, geometric
  products, outer and inner products, duality, grade operations, rotors, lists,
  ranges, indexing, and broadcasting.
- Declare functions `f(x, …) = body`, reduce lists with `min`, `max` and
  `sum`, compare and choose with `if`, and repeat a construction with
  `iterate(f, x0, n)` and `map(f, L…)`.
- Visualize and style VGA(2) vectors and bivectors, and PGA(2) points, ideal
  points, and lines, in a navigable viewport.
- Position and directly manipulate eligible objects with pointer or keyboard
  controls, with undo and redo.
- Drive constructions with scalar sliders and deterministic playback.
- Organize expressions in folders and notes, copy a folder into another
  graph, and keep graphs in a local library with folders, shipped examples,
  and `.zip` archives.
- Save the active document locally, import or export canonical JSON, share a
  scene as a link, and embed it in a presentation.

For example:

```text
V1 = (1, 1)
V2 = (2, 1)
area = V1 ^ V2
rotated = exp(-(pi / 4) * e12) >>> V1
```

The [expression language specification](docs/specifications/language.md)
defines the supported syntax and operations.

## Getting started

### Prerequisites

- Node.js `^22.22.2`, `^24.15.0`, or `>=26.0.0`;
- npm, included with Node.js;
- a modern desktop browser.

Chrome and Firefox on Linux and Safari on macOS were validated for `0.1.0`;
Edge, touch input, and mobile browsers were not claimed. The exact support
matrix and evidence are recorded in the
[0.1 acceptance record](docs/acceptance/vga-2d-visual-workflow.md).

### Run locally

```sh
git clone https://github.com/eharquin/gamut.git
cd gamut
npm ci
npm run dev
```

The development server prints the local application URL when it starts.

### Verify and preview a production build

```sh
npm run verify
npm run preview
```

`npm run verify` runs type checking, linting, the complete test suite, and the
production build. `npm run preview` serves the resulting `dist` directory
locally. Pull requests and pushes to `main` run the same verification. A
published stable release deploys the public site automatically; a maintainer
may also deploy a chosen ref by hand, for browser testing before a release.

## Release status

Release `0.6.8` draws the interface icons as GAMUT graphs, generated from
their graphs in `docs/icons/`. The first **Save** names the graph in the
header, the library's own section becomes **My graphs**, and each library
preview is painted in its graph's theme
([0.6.8 release notes](docs/releases/0.6.8.md)).

Release `0.6.7` tidies the interface: the canvas gets its own options behind
a wrench, with the lock of the view, now saved in the graph; the expression
panel gains a **Text** style that edits the whole graph as text; import and
export move to the library, and the theme to **Settings**
([0.6.7 release notes](docs/releases/0.6.7.md)).

Release `0.6.6` renews the look of the interface: the system's font, the
expressions in JetBrains Mono, a neutral dark theme, an accent color to
choose, and the logo, drawn from its own GAMUT graph, which a long press
opens. Switching algebra keeps the graph's expressions, **Panel options**
gathers the options of the expression panel, and Ctrl+S saves the open
graph ([0.6.6 release notes](docs/releases/0.6.6.md)).

Release `0.6.5` gives a gist project a quieter look for its readers: the
header names the project over the open graph, the canvas says it is
read-only, and **Save project to my library** keeps the changes of the open
graph. It also adds **Copy expression** to the appearance menu of a row
([0.6.5 release notes](docs/releases/0.6.5.md)).

Release `0.6.4` lets the owner of a gist edit its project from GAMUT, with a
GitHub token limited to gists: Save writes the open graph to the gist, and
graphs and folders can be added, renamed, removed and reordered. A gist
project also opens with the library on its Project section
([0.6.4 release notes](docs/releases/0.6.4.md)).

Release `0.6.3` makes the library quicker to use with a gist project: the
panel opens at once, the drawings of the project's graphs are made in
advance, and the docked panel stays open after a graph is opened from it
([0.6.3 release notes](docs/releases/0.6.3.md)).

Release `0.6.2` lets the graphs of a gist project be opened one after the
other without a confirmation: the changes of the open graph are discarded,
as the project is read-only ([0.6.2 release notes](docs/releases/0.6.2.md)).

Release `0.6.1` adds gist links:
- `#gist=<id>` opens a graph stored in a GitHub Gist, with a link of about 60
  characters, and `#gist=<id>.<revision>` pins a revision;
- a gist with several graphs opens as a project, listed in the **Project**
  section of the library and saved to My graphs in one action.

The [0.6.1 release notes](docs/releases/0.6.1.md) explain how to share a
project.

Release `0.6.0` adds incremental evaluation and colors:
- a change re-evaluates only the rows that depend on it, so dragging a point
  of a heavy graph updates the scene about twice as often as in `0.5.0`;
- `rgb`, `hsv` and `hsl` make color values, which an object can take from a
  row, and a list of colors colors a list element by element;
- documents move to format 15 and language version 3, and older documents
  migrate on opening.

The [0.6.0 release notes](docs/releases/0.6.0.md) summarize its figures and
known limitations, and the
[Incremental Evaluation and Color acceptance record](docs/acceptance/incremental-evaluation-and-color.md)
tracks its remaining manual validation.

Release `0.5.0` is a corrective release:
- dragging a point of a heavy graph updates the scene about twice as often;
- panning and zooming no longer evaluate the document;
- typing in a long document paints each character about three times sooner;
- every result stays unchanged, guarded by a versioned snapshot.

The [0.5.0 release notes](docs/releases/0.5.0.md) summarize its figures and
known limitations, and the
[Performance and Corrections acceptance record](docs/acceptance/performance-and-corrections.md)
tracks its remaining manual validation.

Release `0.4.0` adds declared functions, list reductions, conditionals,
iteration and mapping to the expression language, multi-line paste, and
folder deletion, copy and per-section appearance; the
[0.4.0 release notes](docs/releases/0.4.0.md) summarize its scope and known
limitations, and the
[Language Functions and Editing acceptance record](docs/acceptance/language-functions-and-editing.md)
tracks its remaining manual validation.

Release `0.3.0` adds the library panel, expression folders and notes, embed
mode, and algebra-owned coordinate tuples; the
[0.3.0 release notes](docs/releases/0.3.0.md) summarize its scope and known
limitations, and the
[Library and Expression Organization acceptance record](docs/acceptance/library-and-expression-organization.md)
tracks its remaining manual validation.

Release `0.2.0` is the first release shipped as GAMUT and the first with
PGA(2); the [0.2.0 release notes](docs/releases/0.2.0.md) summarize its scope
and known limitations, and the
[PGA 2D Foundation acceptance record](docs/acceptance/pga-2d-foundation.md)
tracks its remaining manual validation.

Release `0.1.0` is the first stable VGA(2) release. The
[VGA 2D Foundation](docs/acceptance/vga-2d-foundation.md) is accepted and the
[VGA 2D Visual Workflow acceptance record](docs/acceptance/vga-2d-visual-workflow.md)
holds the browser matrix and release evidence. The
[0.1.0 release notes](docs/releases/0.1.0.md) summarize the scope, supported
browsers, and known limitations.

The keyboard-only
[VGA 2D Foundation example](docs/examples/vga-2d-foundation.md) is loaded for a
new browser session when no local document exists. The
[PGA 2D Foundation example](docs/examples/pga-2d-foundation.md) walks through
the plane-based projective workflow, which is in progress toward its own
[acceptance record](docs/acceptance/pga-2d-foundation.md).

See the [roadmap](ROADMAP.md) for the planned multi-algebra and research-release
work, and the [changelog](CHANGELOG.md) for user-visible changes.

## Documentation

- [Embedding a scene in a presentation](docs/embedding.md)
- [Design requirements](docs/design-requirements.md)
- [Application architecture](docs/architecture/application-architecture.md)
- [Technology decisions](docs/architecture/technology-decisions.md)
- [Expression language](docs/specifications/language.md)
- [Canonical document format](docs/specifications/document-format.md)
- [VGA convention version 1](docs/specifications/vga-conventions.md)
- [PGA convention version 1](docs/specifications/pga-conventions.md)
- [Limits and interaction constants](docs/specifications/limits-and-constants.md)
- [Project workflow](docs/project-workflow.md)
- [JOSS readiness](docs/publication/joss-readiness.md)
- [GAMUT GitHub Project](https://github.com/users/eharquin/projects/3)

## Contributing and citation

GAMUT is open-source software under the [MIT License](LICENSE). Read the
[contribution guide](CONTRIBUTING.md) before proposing substantial work. If you
use GAMUT in research, citation metadata is available in
[`CITATION.cff`](CITATION.cff); since `0.2.0` it carries the GAMUT name and
repository, while the `0.1.0` release remains citable under its historical
MultiVector name.
