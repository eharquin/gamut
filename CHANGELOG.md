# Changelog

GAMUT records user-visible and scientific changes here from the start of
its release process. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and planned releases
use [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

Planned as 0.7.0, a release candidate awaiting its manual acceptance (#494).
Release notes: [docs/releases/0.7.0.md](docs/releases/0.7.0.md).

### Added

- **Conformal geometric algebra CGA(2)** (#495), the third algebra, in the
  algebra menu, under CGA convention version 1 (#497):
  - its language (#499): the constants `n0` and `ninf`, the blades `e1` to
    `e1234`, `ps`, the constructors `point(x, y)`, `circle(x, y, r)` and
    `line(a, b, c)`, and `(x, y)` as a point;
  - its drawing (#500): points, point pairs, flat points and tangents as
    markers, circles, clipped lines, imaginary circles and pairs dashed;
  - its drags (#501): points, circles by centre and radius, and lines;
  - its values in the null frame `n0, e1, e2, ninf` or the diagonal frame,
    chosen in **Settings › Values › Basis** (#557);
  - the switch from and to it, which keeps the points and names what the
    other algebra lacks, and says that `^` and `&` swap roles between PGA and
    CGA (#502);
  - seven examples in a **CGA(2)** folder of the library, checked against
    Kingdon (#503);
  - an engine that replays 140 reference values computed with Kingdon
    (#498).

- Three CGA(2) bench graphs and the 0.7.0 performance baseline (#581).

### Changed

- The question before an algebra switch is a dialog of the application, not
  the browser's (#582).

- The first point created on the canvas takes the place of the empty row of a
  new graph, and a new empty row follows it (#584).

- A gesture allocates less per list element: 9.5–9.8 MB per update on the
  drag of `pga-sdf-marching`, against 15.8–16.0 MB (#446).

- The theme is a preference of the reader, kept by the browser, and no longer
  a setting of each graph: opening a graph, a link or an example never changes
  it, and the library draws every preview in it (#595, reverses #568). Format
  version 17 drops `view.display.theme`; earlier graphs open as before, and the
  theme of the graph autosaved by an earlier version becomes the preference
  once.

### Fixed

- A gesture over a graph that maps a function of the moving value no longer
  keeps every earlier frame in memory (#579).

- The separators of the expression panel all show at a fractional browser
  zoom (#583).

## 0.6.8 - 2026-12-10

Release notes: [docs/releases/0.6.8.md](docs/releases/0.6.8.md); tag
[`v0.6.8`](https://github.com/eharquin/gamut/releases/tag/v0.6.8). Cut from
`v0.6.7` on `release/0.6.8`, without the CGA(2) work of `main`.

### Added

- **Interface icons drawn as GAMUT graphs** (#542): twenty icons, each a
  graph in `docs/icons/`, chosen from three sets drawn in the style of the
  logo. `npm run icons:generate` writes their paths into the code, and a test
  checks that the code matches the graphs. They are drawn at 24 px, in the
  text color.

- The first **Save** of a graph focuses its name in the header, proposing
  **Untitled graph**, then **Untitled graph 1**, **2**…; **Enter** or a second
  **Save** saves it and opens the library (#542).

### Changed

- **Save** is a word, filled in blue when the graph has unsaved changes;
  **Library**, **Copy link** and **Settings** have no border; the **Algebra
  information** button is removed (#542).

- The library's own section is called **My graphs**. Its filters read
  **Filters: All / VGA / PGA**, **New graph** is written out, cards show
  **VGA** or **PGA** without the **Open** badge, and the confirmations to
  delete appear on the card or folder row concerned (#542).

- The canvas options sit above the zoom buttons, and the zoom level is hidden
  while the view is locked. **Panel options** sit beside **Add**, which is
  drawn in the text color. The divider's buttons sit in its top corners
  (#542).

- A graph without a name is called **Untitled graph** (#542).

- Pushes and pull requests to `release/**` branches run the verification
  job; a release cut from an earlier tag may pass verification there (#575).

### Fixed

- Each library preview is painted in its graph's theme, not in the
  interface's: in the dark theme, light graphs and the examples have light
  previews (#568).

## 0.6.7 - 2026-12-09

Release notes: [docs/releases/0.6.7.md](docs/releases/0.6.7.md); tag
[`v0.6.7`](https://github.com/eharquin/gamut/releases/tag/v0.6.7).

### Added

- **Text** style of the expression panel (#491): the whole graph as one
  editable text, its algebra, view and folders on `@` lines, then one row per
  line with its settings as indented `key: value` lines.

- **Canvas options** (#540, #553): a wrench in the canvas toolbar opens the
  grid, axes, graduations, object size and **Lock viewport**. While locked, a
  padlock shows under the wrench and the zoom buttons are hidden.

- A house in the canvas toolbar returns to the home view, the origin at
  100 %, and hides when the view is there (#539).

- The value of a canvas slider can be typed in place, and a **×** takes the
  slider off the canvas (#478, #479).

- A scene or gist link pasted into the address bar of an open tab opens it,
  after asking when the graph has unsaved changes (#477).

- Before switching algebra, the expressions that would be in error are named
  (#509).

- **Settings › About** shows the version and commit of the build and links to
  the GitHub repository (#534); the performance monitor shows them with the
  browser (#532).

### Changed

- **Format version 16:** the lock of the canvas view is saved in the graph,
  instead of the browser (#521); a new graph opens unlocked (#524).

- The header keeps the graph's name, **Save**, **Library**, **Copy link** and
  **Settings**: Import and Export move to the library's **⋯** menu (#541), and
  the theme button is gone. The theme is light by default and set in
  **Settings** (#536).

- **Enable labels** moves to **Panel options** (#551).

- The questions before discarding changes come in a centered modal dialog
  (#526); holding the logo asks first when the graph has changes (#489).

- A double-click on the canvas creates `A = (x, y)`, valid in VGA(2) and
  PGA(2) (#511).

- The panel always keeps one expression row (#475); a folder's number of rows
  moves to its Appearance menu (#490).

- The **×** of a row sits in its top right corner, the eye under it (#555);
  double chevrons collapse the panel and hide the canvas (#538); the square
  button of the canvas is gone (#539).

- Equivalent controls share one style: close buttons, menu frames, focus
  rings, the **×** of folders and of canvas sliders (#492, #516, #519, #529,
  #537). The Text style shows no help paragraph (#544).

- The logo graphs are drawn at object scale 1, sized by an `object_size`
  variable (#528).

## 0.6.6 - 2026-12-07

Release notes: [docs/releases/0.6.6.md](docs/releases/0.6.6.md); tag
[`v0.6.6`](https://github.com/eharquin/gamut/releases/tag/v0.6.6).

### Added

- **The logo** (#482), centred in the header, is drawn from its own GAMUT
  graph: its G is one rational quadratic Bézier with a negative weight, each
  leg of the A a circular arc. Holding the logo closes its G, then opens the
  logo graph of the current theme; a click does nothing. The graph explains
  itself in comments, and its points can be dragged to reshape the letters.

- **Accent** (#481): in **Settings**, the interface can take a hue of the
  palette instead of ink. It is a preference of the browser.

- **Ctrl+S** or **⌘S** (#485) saves the open graph as **Save** does, instead
  of the browser's **Save page as**.

### Changed

- The interface uses the system's font, the expressions JetBrains Mono,
  shipped with GAMUT, and the dark theme neutral greys (#480).

- **Undo** and **redo** move to the left of the header, above the expression
  panel; the algebra menu moves to the middle of the expression toolbar and
  reads **PGA** or **VGA** (#482).

- Switching algebra keeps the graph's expressions, read again in the new
  algebra, instead of replacing them with the algebra's showcase; only a graph
  saved in **My library** or in a project asks first (#483).

- **Panel options**, a button at the right of the expression toolbar, gathers
  the options of the expression panel: **Show multivector values**, **Decimal
  places**, **Show approximated residue** and **Panel style**. **Settings**
  keeps those of the canvas and of the interface.

- The handle that moves a row or a folder shows a thin bar in the row's left
  margin, as tall as the row, only while the row is under the pointer,
  instead of a column of dots; on a touch screen it stays shown.

- **+** in the expression toolbar opens the add menu (**Expression**,
  **Comment**, **Folder**); a copied folder or expression is pasted with
  Ctrl+V or ⌘V, and the menu's **Paste** is gone. In the library, **New
  graph** is a **+** and **New folder** becomes **Add folder** (#484).

### Fixed

- The origin of the axes keeps its size when **Object size** changes in the
  settings.

- A row can be dragged past a last folder that is collapsed: the bottom of a
  collapsed folder's header drops the row after the folder, and the mark of a
  drop at the end of the list shows under the last row shown, instead of on a
  row hidden in that folder.

- Typing in a numeric field of a folder's appearance menu keeps the focus in
  the field, instead of moving it to **Visible** after each character (#476).

- An embedded scene in a page served over HTTP says that the page must be
  served over HTTPS, and that the link is fine, instead of calling the link
  incomplete or damaged (#433).

## 0.6.5 - 2026-12-04

Release notes: [docs/releases/0.6.5.md](docs/releases/0.6.5.md); tag
[`v0.6.5`](https://github.com/eharquin/gamut/releases/tag/v0.6.5).

### Added

- **Project mode in the header**: while a graph of a gist project is open,
  the centre of the header gives the project's title over the name of the
  open graph; a click on the title shows **Library › Project**. A
  **Read-only** tag sits in the corner of the canvas, unless the owner is
  editing the project.

- **Copy expression** (#465), in the appearance menu of a row, copies the
  row with its appearance (style, color, label, control and the other
  settings of the menu), as **Copy folder** copies a folder. A paste in the
  expression panel, or **Paste** in the add menu (formerly **Paste folder**),
  adds it after the focused row, with a new identity. Its color row is kept
  within the same graph.

### Changed

- The algebra of the header is plain text (its name, in the accent color,
  with a caret and an information icon) instead of a capsule.

- The **Project** section of the library is quieter: one sentence says that
  the project is read-only and that saving it to the library keeps changes
  locally; **Links to this project** and the algebra filter are gone; and
  **Edit this project…** is offered only on a link with `&edit=1`, or once a
  token is kept on the device, so that readers never see it.

- **Save project to my library** moves into a **Project actions** menu (⋯)
  at the right of the project's title.

### Fixed

- **Save project to my library** keeps the changes made to the open graph,
  and the reader goes on with its copy in My library, instead of a temporary
  graph whose changes were lost, with a note about Import library that did
  not apply.

- Saving a graph to the library no longer closes a library panel the user
  had opened; the panel closes only when Save opened it to ask for a name.

## 0.6.4 - 2026-12-04

Release notes: [docs/releases/0.6.4.md](docs/releases/0.6.4.md); tag
[`v0.6.4`](https://github.com/eharquin/gamut/releases/tag/v0.6.4).

### Added

- **Editing a gist project** (#460): the owner of a gist edits its project
  from GAMUT with a fine-grained personal access token limited to
  **Gists: Read and write**, given in the **Project** section. **Save**
  writes the open graph to the gist, and new graph, copy from My library,
  rename, remove, move, reorder, folders and title write it at once, each as
  one revision. A write first checks that the gist has not changed elsewhere,
  and otherwise offers **Reload project** or **Overwrite**. Pinned links and
  other accounts stay read-only; the token is kept for the tab unless
  remembered, sent only to `api.github.com`, and removed by **Forget token**.

### Changed

- Opening a gist project opens the Library panel at once (#461), on its **Project**
  section, so that its graphs are in view. Below 720 px, where the panel
  covers the graph, it stays closed.

## 0.6.3 - 2026-12-04

Release notes: [docs/releases/0.6.3.md](docs/releases/0.6.3.md); tag
[`v0.6.3`](https://github.com/eharquin/gamut/releases/tag/v0.6.3).

### Changed

- Opening a graph, an example, or a graph of a shared project from the
  docked Library panel leaves the panel open, so that the next one is one
  click away. Below 720 px, where the panel covers the graph, it still
  closes.
- The library opens at once: the drawings of its graphs follow a few at a
  time instead of delaying the panel, and each one is made only once. The
  graphs of a shared gist project are drawn while the page is idle, so that
  Library › Project shows them as soon as it opens.

## 0.6.2 - 2026-12-03

Release notes: [docs/releases/0.6.2.md](docs/releases/0.6.2.md); tag
[`v0.6.2`](https://github.com/eharquin/gamut/releases/tag/v0.6.2).

### Changed

- Opening another graph of a shared gist project no longer asks to discard
  the changes of the open one: they are discarded, as the project is
  read-only. Leaving a graph of My library with changes still asks.

## 0.6.1 - 2026-12-03

Release notes: [docs/releases/0.6.1.md](docs/releases/0.6.1.md); tag
[`v0.6.1`](https://github.com/eharquin/gamut/releases/tag/v0.6.1).

### Added

- **Gist links** (#422): `#gist=<id>` opens a graph stored in a GitHub Gist,
  with a link of about 60 characters whatever its size. `#gist=<id>.<revision>`
  pins a revision, and `&file=<name>` names a graph. The gist is read without
  credentials from GitHub only, validated as a JSON import, and opened in a
  temporary session, in embed mode too.
- **Gist projects** (#428): a gist with several graphs opens as a project.
  The library panel lists its graphs in a **Project** section, in file-name
  order or in the order and folders of an optional `gamut.project.json`.
  They open in the same temporary session, and **Save project to my library**
  copies them all into a new folder.

### Compatibility

- No format change: canonical document format 15 and language version 3, as
  in 0.6.0.

## 0.6.0 - 2026-12-03

Release notes: [docs/releases/0.6.0.md](docs/releases/0.6.0.md); tag
[`v0.6.0`](https://github.com/eharquin/gamut/releases/tag/v0.6.0); acceptance
record: [Incremental Evaluation and Color](docs/acceptance/incremental-evaluation-and-color.md)
(manual validation pending, #419).

### Added

- **Color values** (#381): `rgb(r, g, b)`, `hsv(h, s, v)` and `hsl(h, s, l)`
  make a color, with components from 0 to 1 and the hue in radians.
  - A component out of range is a diagnostic.
  - A color is the value of a row, shown by its swatch.
  - Its menu shows its components, offers the palette and a picker, and
    rewrites it in another space when its components are numbers.
- **Colors from a row** (#416): an object can take the color of a color row,
  which it follows by identity. When the row is gone or invalid, the object
  falls back to its style with a diagnostic. A folder's **Color** section
  carries it, and pasting a folder keeps the color rows copied with it.
- **Lists of colors** (#415).
  - A list of colors is built by listing colors, by a color function over
    lists (lists of lists included), or by indexing.
  - It colors a list object element by element, and fewer colors spread
    along it as a gradient.
  - A list of more than 64 elements is drawn in 64 colors, one path per run.
  - The swatch of such an object shows its colors.
- The example *A Bézier curve in color* (`pga2-bezier-gradient`).

### Changed

- **Heavy graphs follow the hand at the display rate.**
  - Dragging the ray origin of `pga-sdf-marching` updates the scene 46 times
    per second instead of 23. Each move evaluates in 10 ms instead of 30 and
    allocates 15 MB instead of 31.
  - The playback of `pga-slider-trace` runs at 53 updates per second instead
    of 8.
  - Dragging the root of `pga-dependency-chain` runs at 28 updates per
    second instead of 11.

  The figures before and after are in the acceptance record.
- A change re-evaluates only the rows that depend on it (#392), and an anchor
  candidate is checked by evaluating the dragged row alone (#395).
- List elements carry structured identities, `map` runs on columns when its
  function is arithmetic on numbers, and each element is classified and
  written once (#393).
- The plain markers of a long point list are drawn as one path (#394).
- A scene draws at most about 1,000 line orientation ticks, and a new list of
  lines starts without them, like a single line (#440, found by #417).
- Expression rows out of view skip their style and layout (#443, found by
  #418).
- The performance baseline records the causes of the two limits investigated
  (#417, #418).

### Compatibility

- Canonical document format 15 (`Appearance.colorItemId`) and language
  version 3, which reserves `rgb`, `hsv` and `hsl`. Earlier documents
  migrate on opening. 0.5.0 cannot open a format 15 document, and keeps it
  as #275 describes.

## 0.5.0 - 2026-12-01

Release notes: [docs/releases/0.5.0.md](docs/releases/0.5.0.md); tag
[`v0.5.0`](https://github.com/eharquin/gamut/releases/tag/v0.5.0); acceptance
record: [Performance and Corrections](docs/acceptance/performance-and-corrections.md)
(manual validation pending, #397).

### Changed

- **Heavy graphs respond about twice as fast.** On the
  `pga-sdf-marching` benchmark graph:
  - dragging a point updates the scene about 23 times per second instead of
    12, 44 ms after the pointer moves instead of 87 (median), each move
    evaluates in about 32 ms instead of 64, and allocates about 31 MB
    instead of 89;
  - typing in a document of 990 rows paints each character in about 91 ms
    instead of 252.

  The figures before and after are in the acceptance record.
- PGA(2) and VGA(2) products are computed directly on their coefficients,
  through a table of the products of basis blades that ganja.js gives once
  at load (#384). Composite PGA(2) operations, such as rotor sandwiches,
  evaluate two to three times faster. ganja.js remains the oracle the tests
  compare every product with.
- Dividing by a scalar scales instead of solving the general inverse (#383),
  with the same values and diagnostics.
- Panning and zooming no longer evaluate the document (#388): they run at
  60 FPS on heavy graphs.
- While the base of a vector is dragged, anchors that cannot hold a position
  are rejected without evaluating the document, which removes the stalls
  near points of a PGA(2) graph (#389).
- The active document is autosaved at the end of a drag, a held key or a
  playback, when the page is hidden, and at most every 500 ms during it,
  instead of on every frame (#387). A pan or a zoom is saved the same way.
- The unsaved-changes check of a library graph serializes the saved revision
  once, and nothing while only the view changes (#386).
- Canonical JSON sorts its keys by code unit, about five times faster, with
  the same canonical bytes (#385).
- The expression panel classifies each value once, formats only the values
  it shows, and gives a long value its full-text title on hover (#390).
- A rendered list element carries its owning item, instead of an identity
  parsed on every frame (#391).
- `bench/browser/measure.mjs` measures pans, zooms and anchor sweeps, counts
  painted updates rather than autosave writes, runs in a visible window, and
  reports the input to frame of a drag under a mouse-like 60 Hz stream and
  the memory allocated per update (#382, #397).
- The panel resizing moves out of `App.tsx` into `usePanelResize` (#359).

### Added

- A versioned reference snapshot of the evaluation results of every shipped
  example and benchmark graph, which every optimization must leave
  unchanged (#396, PERF-003).
- The `PERF` responsiveness requirements, and the Performance and
  Corrections milestone requirements and acceptance record (#397).

## 0.4.0 - 2026-11-30

Release notes: [docs/releases/0.4.0.md](docs/releases/0.4.0.md); tag
[`v0.4.0`](https://github.com/eharquin/gamut/releases/tag/v0.4.0); acceptance
record: [Language Functions and Editing](docs/acceptance/language-functions-and-editing.md)
(manual validation pending, #378).

### Changed

- A folder overwrites the appearance of its rows section by section (#376):
  each section of its menu, **Color**, **Points**, **Vectors** and the
  others, has a switch at the end of its title. **Color** alone gives every
  row the folder's color and opacity, each keeping its own stroke and size;
  a kind section applies to the rows of that kind only. **Overwrite
  appearance** turns every section on or off, and shows mixed while only
  some are on. A row's menu disables the sections a folder overwrites and
  names it. Canonical format version 14 stores the sections; version 13
  folders, which overwrote everything or nothing, migrate unchanged.
- A folder that overwrites its rows' appearance keeps its swatch in view
  without hovering its row, as a hidden folder keeps its eye; hovering the
  row of such a folder, or of a hidden one, shows all its actions again.
- A folder's **Overwrite appearance** switch no longer shows a note under
  it while on.
- Each algebra's interpretation owns its classification tolerance and
  decides which coefficients the display omits when residue is hidden (#68);
  PGA(2) has its own constants (PGA conventions, section on classification).
  Propagated error envelopes and Float32/Float64 profiles are tracked in
  #361.
- **Language version 2: operations on a value are functions** (#342). Write
  `norm(A)`, `inorm(A)`, `dual(A)`, `inverse(A)`, `reverse(A)` and
  `involution(A)` instead of `A.norm`, `A.inorm`, `A.dual`, `A.inverse`,
  `A.reverse` and `A.involution`; the postfix forms now report a diagnostic
  that names the function. `norm` works in VGA(2) as in PGA(2). `~A`, `!A`,
  `A.e12`, `A.g1`, `P.position` and `V.head` are unchanged.
- Documents, scene links, library entries and archives written in language
  version 1 are rewritten on load, in item sources, positions, slider bounds,
  appearance sources and label insertions: `(A + B).norm` becomes
  `norm(A + B)`. The shipped examples are written in version 2. A document of
  a later language version is refused.
- The names `norm`, `normalize`, `inorm`, `inormalize`, `dual`, `inverse`,
  `reverse`, `involution`, `sum`, `if`, `sign`, `iterate` and `map` are reserved in every algebra: an item declared
  with one of them becomes a diagnostic. None of the shipped examples declares one.

### Added

- **Copy folder**, in a folder's appearance menu, copies the folder with its subfolders,
  rows and appearances, to paste into any graph, in another tab or browser
  too (#366): press Ctrl+V or ⌘V in the expression panel, outside a source
  editor, or choose **Paste folder** in the add menu. The folder goes after
  the focused row or folder, renamed `Name 2` if its name is taken, as one
  undo step; the status message counts the rows that reference names the
  graph lacks, and warns when the folder comes from another algebra. Pasted
  into an expression, the copy gives its sources, one row per line.
- A folder can be deleted together with its subfolders and rows: hold the
  red **Delete folder** button of its appearance menu for one second, with
  the pointer or with Enter or Space, as for clearing every expression
  (#364). The deletion is one undo step. **Remove folder**, on the row, still
  keeps the rows. A graph without a visualizer, whose folders have no menu,
  has the hold on the folder's row.
- Pasting several lines into an expression row makes one row per non-blank
  line, after the row pasted into and in its folder, as one undo step (#336).
  A line that starts with `"` becomes a note; a line that starts with `/`
  stays an expression, even when edited, so a paste never makes a folder. A
  paste that would exceed 1,000 rows is refused.
- Opening a graph written by an earlier version of GAMUT, from a file, the
  library, a scene link or the autosaved working copy, says so in a status
  message: the versions, the rows rewritten in the current language by name,
  and that saving writes the new format (#343). An archive import counts its
  migrated graphs.
- `normalize(A)` and, in PGA(2), `inormalize(A)` divide a value by its norm or
  its ideal norm; a zero norm is a domain diagnostic (#342).
- List reductions `min(L)`, `max(L)` and `sum(L)` (#338): `min([d0, d1, d2])`
  replaces a tree of two-argument `min` calls, and `sum(points) / 3` is a
  centroid. `min` and `max` of an empty list, or of a list with a non-scalar
  element, report a diagnostic with the element index; `sum([])` is zero.
- Comparisons `<`, `<=`, `>`, `>=`, `==` and `!=`, the conditional
  `if(c, a, b)` and `sign(x)` (#339). A comparison gives `1` or `0`, exactly,
  with no tolerance; `if` evaluates only the branch it selects, so
  `if(u != 0, u / abs(u), 0)` is defined at `u = 0`, and a list condition
  selects element by element. A row `a == b` no longer reads as a declaration
  of `a`.
- Functions declared in the document, `f(x, …) = body` (#340): a formula used
  in several places is written once, as in
  `sdf(P) = min(norm(P & C) - rc, (G ^ P).e012 / norm(G))`, and called with
  values or lists. A function row shows its signature and draws nothing.
  Recursion is reported as a cycle, a parameter cannot have the name of an
  item, and calls nest at most 32 deep. Labels and slider bounds may call
  functions.
- Bounded iteration `iterate(f, x0, n)` (#341): the `n + 1` states of a
  recurrence in one row, such as a sphere-traced ray
  `path = iterate(step, O, n)` with a slider on `n`, instead of one row per
  step. The length is checked before the first step, and a failing step
  fails the row with its index.
- `map(f, L1, …, Lk)` (#360) applies a declared function element by element:
  `boxes = map(place, Mk)` places one shape per motor in one row, and
  `balls = map(ball, path, ds)` draws a circle per step of a traced ray with
  no index arithmetic. When every call returns a list, the result is a list
  of lists, which only `map` makes: indexing reads it (`L[i]`, `L[i][j]`),
  the canvas draws each inner list as its own point list, with its own
  border and fill and nothing joining two of them, and every other
  operation refuses it (`LANG_NESTED_LIST`). The first-argument diagnostic
  of `iterate` and `map` is `LANG_FUNCTION_ARGUMENT`.

### Fixed

- A long drag on a heavy graph no longer renders the editor twice per move
  (#368): the autosave and the canvas selection updated their state after
  every change even when nothing changed, which made React report "Maximum
  update depth exceeded" after about fifty moves, and could freeze and crash
  the tab.
- In PGA(2), a far point or line is no longer read as being at infinity:
  `point(1E+6, 0)` was classified as an ideal point and `line(1, 0, -1E+6)`
  as the line at infinity, because the weight that decides was measured
  against the distance from the origin (#68). The weight now has its own
  tolerance, and elements are read at infinity only beyond about `1E+9` units.
  The normalized meet of lines closer than about `1E-7` units now reads as a
  far point rather than an ideal one (PGA conventions).
- With residue hidden, a value omits only the coefficients its classification
  ignored (#68): a coefficient the kind keeps stays, however small, such as
  the `y` of a VGA(2) vector `(1, 1E-7)` or of `point(1E+6, 0.5)`, and a far
  point's `e12`.
- A stored graph that GAMUT cannot read, such as one saved by a later
  version, is no longer replaced by the example when the page opens (#275).
  Nothing is saved over it until the graph is edited, it is kept first, and
  a version that reads it adds it to My library and says so.
- Escape during a drag on the canvas releases the drawing order the drag
  froze, so hovering or focusing a row again brings its object's handles on
  top.

## 0.3.0 - 2026-11-20

Release notes: [docs/releases/0.3.0.md](docs/releases/0.3.0.md); tag
[`v0.3.0`](https://github.com/eharquin/gamut/releases/tag/v0.3.0); acceptance
record: [Library and Expression Organization](docs/acceptance/library-and-expression-organization.md)
(manual validation pending, #272).

### Scientific capabilities

- A coordinate tuple is resolved by the active algebra instead of a hidden
  `vector` call (#180). In PGA(2), `(x, y)` is `point(x, y)` and `(x, y, w)`
  the homogeneous `point(x, y, w)`, so `(x, y, 0)` is the ideal point in
  direction `(x, y)`; a triple is never a line. In VGA(2), `(x, y)` stays
  `vector(x, y)` with exactly two components. Any other number of components,
  such as `(1,)` or `(1, 2, 3)` in VGA(2), gives an arity diagnostic at the
  tuple that does not mention `vector`.
- Tuple and `vector(…)` components accept any expression, as constructor
  arguments do: `(X[1], 2)` and `(A.norm, 1)` evaluate, a list literal such as
  `([0, 1], 2)` broadcasts, and a non-scalar component is rejected at
  evaluation with the constructor's scalar diagnostic instead of a syntax
  error (#180).

### Document and convention changes

- Language section 7 makes the tuple algebra-neutral: the active definition
  declares the constructor and arities it denotes. The `(1,)`, 3-component
  and excess-component rules are removed for VGA(2) and left to VGA Core
  (VGAC-004); VEC-001 to VEC-003 say so. The new PGA-015 states the PGA(2)
  rule and the PGA convention section 9 lists the tuple next to the
  constructors. The language version does not change (#180).
- Format version 12 adds `labelOnly`, `draggable` and
  `sliderInCanvas` to every appearance record, `center` to the label anchors
  and `labelsVisible` to the display settings. Version 11 documents migrate to
  labels drawn with their object, all shown, objects draggable and sliders in
  their rows only (#316).
- A label angle is in radians and periodic: any angle is accepted, such as
  `pi / 4` or `2 * pi + 0.5`, and angles 2π apart are the same. Version 11
  documents keep their angles: a source `30` in degrees becomes
  `30 * pi / 180` (#316).
- The eight label positions lie on the circle whose radius is the label
  distance, so a diagonal label is as far from its object as the others; the
  default distance is 20 px instead of 8 (#316).
- A vector, and the arrow of an ideal point, have a **Size** instead of a
  **Width**, stored in `pointSizeSource` in the units of a point's size: the
  base is the point of that size and the shaft, arrowhead and head point grow
  with it. A vector saved with a width keeps its look until a size is set
  (#317).
- Width, size, label size and label distance take any finite scalar; a
  negative value draws as 0. They no longer fall back to the default outside
  0.25–10, 1–20, 6–36 and 0–40 (#317).

### Interface and accessibility

- The appearance menu no longer moves when one of its sections folds or
  unfolds, or when a setting shows or hides options: placed once against its
  swatch, it stays where it is and moves up only as far as it needs to stay
  in the window (#330).
- The **Points** section of a list's appearance menu has three rows of
  buttons: **Points** (shown or hidden), **Border** (closed, open, or none)
  and **Fill** (filled or not, offered from three points on), drawn independently: a list can show its
  fill alone, its border alone, or hide its points without a border. Below
  them come the style of each part drawn, with a **Fill opacity**, a share of
  the list's color (20 % by default). The fill closes the polygon of at least
  three finite points whatever the border, on the canvas and in library
  thumbnails. Automatic labels keep out of a filled polygon when they can,
  the labels of its own points included. Stored as `fill` and
  `fillOpacitySource` in `primitiveStyles.points` (format 13, #332).
- The library panel is a gallery: 420 px wide by default instead of 320, it
  widens to the left from its edge (drag, arrow keys, double-click to reset),
  and its cards fill as many columns as it holds. A search field narrows My
  library by name and Examples by name or description. New graph and New
  folder sit beside the search; Save as new graph, Export library and Import
  library move to a ⋯ menu, and each card's Rename, Duplicate, Move and Delete
  to the card's own ⋯ menu. The open graph's card is marked **Open**, and an
  example's card offers **Add to my library** on hover or focus (#328).
- Settings gain a **Diagnostics** section with a **Performance monitoring**
  switch, off by default and kept by this browser (not by the graph), that
  shows a frame in the bottom-right corner of the canvas with the frame rate,
  the longest frame of the last second, the mean time to evaluate the
  document and to render the app, the number of expressions and of drawn
  SVG elements, and the JavaScript heap where the browser reports it. It is
  not offered in NoViz nor in an embed (#326).
- The **Label** section gains an **Only label** switch that draws the label
  without its object, which can still be dragged. The position grid gains
  **Center**, on the object itself; **Auto** moves beside the grid (#316).
- Settings gain an **Expression labels** switch, on by default and saved
  with the graph, that shows or hides every label of the canvas; each object
  keeps its own label setting. While it is off, the rows show no **Label** line and the
  appearance menu greys out its label switch, with a note saying why.
  **Axes and labels** becomes **Axes and axis names**, so that the two are
  not confused: it shows the axes, the origin and the names x and y (#316).
- Each object that can have a label has a **Label** checkbox at the end of its
  row, after its value and its position, which does what the menu's label
  switch does; the text field shows beside it while the label is on (#316).
- A label can show values: `A = ${t}` draws `A = 12` and follows `t`. Any
  expression works, `${2 * t}` or `${P}` included, formatted like the values
  of the panel; one that fails shows `?` and its reason under the label
  field. `\$` writes a dollar sign; a lone `$` is reserved for inline math
  and draws as written, with a warning (#316).
- A point, a vector or a line that can be dragged on the canvas can be held
  in place: a button with crossed arrows under its color swatch, or the
  **Draggable** switch beside **Visible** under the kind in its appearance
  menu, removes its handles until it is made draggable again (#317).
- A new scalar slider leaves its minimum, maximum, and step empty. Empty
  fields are derived from the value `t` and shown greyed: the maximum is `t`
  beyond 10 and 10 otherwise, the minimum is `t` below −10 and −10 otherwise,
  and the step is a hundredth of the interval. A drag or a playback keeps
  the interval it started with (#318).
- The interval of a scalar slider (`min ≤ t ≤ max step n`) shows only while
  its row has the focus. Clicking play or pause, dragging the slider, or
  opening the appearance menu with the pointer no longer focuses the row;
  opened from the keyboard, the menu still returns the focus to the swatch
  (#318).
- The slider's thumb is drawn like a point of the canvas and keeps its size
  when **Object size** changes; every slider bar has the same length, the
  bounds on either side taking a fixed width (#318).
- The **Animate** menu of a scalar has a **Speed**: 1 crosses the interval in
  2 s, 2 is twice as fast; the arrows on either side halve and double it.
  It is stored as the existing duration of the animation. A new speed takes
  effect while the animation plays, from where it is (#318).
- A scalar's appearance menu has a **Canvas** switch, off by default, that
  also puts its slider on the canvas: a card in the bottom-left corner shows
  `t = 3.5`, the slider and play, and drives the scalar like the row's
  slider. The interval is still edited in the row (#318).
- A row shows its kind followed, on the same line, by its value as plain
  text in a lighter color; the **norm** button ends that line at its right
  edge. A value too long for the panel is cut short and shows in full on
  hover. The norm button shows while the row is hovered or focused, and
  always once a mode is on. The description after the kind (such as
  "at (1, 2)") is no longer shown, and is still read out by screen readers
  (#319).
- The eye that shows or hides an object moves to the top right corner of the
  row, above the delete cross, which is centred in the row's height; the drag
  button moves above the color swatch. The blue dot that marked a unit norm
  is gone. A row without an eye, such as an empty or invalid one, centres its
  cross too. An empty row shows no grey dot, since it may yet become an
  expression, a note or a folder (#319).
- The appearance menu shows the kind in the color of the object (#319).
- In NoViz, the cards style sits in the same centred column as the lines
  style (#319).
- Dragging a point or vector written as a tuple rewrites the tuple in place,
  so `P = (2, 1)` becomes `P = (2.5, 1)`, not `point(2.5, 1)`. PGA position
  fields accept the tuple `(x, y)` and keep it when the base is dragged; the
  position diagnostic that pointed tuples to `point(1, 2)` is gone (#180).
- A weighted point `point(x, y, w)`, or the tuple `(x, y, w)`, can be dragged
  and moved with the arrow keys, keeping its weight: dragging it to `(X, Y)`
  rewrites `point(X·w, Y·w, w)`, rounded with the pointer step scaled by
  `|w|`, so `P = point(4, 2, 2)` dragged to `(3, 1)` becomes
  `P = point(6, 2, 2)`. A negative weight keeps its sign and a weight written
  as a name is not touched; a weight that depends on a rewritten coordinate,
  or too small for eight decimals, leaves the point without a handle. Arrow
  keys announce where the point is drawn. `point(x, y, 0)` and `(x, y, 0)` are ideal points
  and get the head and base handles of `ipoint(x, y)`, keeping the zero.
  PGA-VIZ-003 and decision D10 are extended (#181).

### Added

- **Settings** › Theme › **Panel style** offers *Cards* besides the default
  *Lines*: the rows keep their content and sit in rounded boxes on a grey
  ground, the rows of one folder are joined in one box under the folder's
  name, and notes outside folders lie on the ground. The choice is kept per
  browser, and a temporary shared scene keeps the default.
- The expression toolbar has one add control: **+** adds an expression, and
  the arrow beside it opens a menu that adds an expression, a comment (a
  note), or a folder, each shown with the key that does the same in a row
  (Enter, `"`, `/`). The menu is keyboard operable. Undo and redo are drawn
  as arrows.

- Notes: typing `"` first in an expression row makes the row a note, an
  annotation shown as text and never evaluated, drawn, or referenced. The
  quotation mark is a trigger and is not stored, so a note may start with any
  character, `#` included. Backspace before the first character of a note
  makes it an expression again, with its text, in one undo step. The position,
  normalization, and slider of a row that becomes a note are cleared, and undo
  restores them. Notes are stored in canonical format version 9 with their
  kind and without a marker; a document written during the development of
  0.3.0, whose comment rows kept a leading `#`, loses that `#` on load.
  A note is written on several lines: Enter adds a line and Ctrl or Cmd with
  Enter adds the next row. A note shows its source only while it is edited;
  otherwise only its rendered text shows, and a click on it, or focus, edits
  it again. Escape shows the rendered text without leaving the row. Besides
  the inline subset, a note has headings (`#`, `##`, `###`), bullet and
  numbered lists with one nested level, quotes (`>`), code blocks between
  fences, and rules (`---`); a backslash keeps `#`, `>`, `-`, `+` or a list
  number literal. Raw HTML, images, and tables stay text. Mathematics is
  written in TeX, `$…$` inline and `$$…$$` on its own lines, and typeset with
  KaTeX, which is fetched with its fonts from the application itself the
  first time a note with mathematics is shown; `It costs $5 and $10` stays
  text and `\$` is a literal dollar. TeX commands that create links, load
  images, or set attributes are refused.
  The text supports `**bold**`, `*italic*`, inline `` `code` ``, backslash
  escapes, and `[links](https://…)` limited to `http`, `https`, and `mailto`,
  with their parsed destination shown (web links open in a new tab); `a*b*c`, `2*3`, and
  `x_1` stay literal, and raw HTML is shown as text. The expression
  reference lists the syntax under **Comments** (#187).
- A **Show multivector values** setting in the display menu, on by default,
  hides the values under the expressions and the list elements while keeping
  their descriptions, diagnostics, controls, and the drawing, so a value can be
  worked out by hand before it is revealed. A hidden value is announced as
  hidden to assistive technologies. The setting is stored in the document, as
  `ViewState.display.valuesVisible` in canonical format version 8, so it is
  saved, exported, and carried by scene links and library graphs; earlier
  documents open with their values shown. Release 0.2.0 cannot open a version
  8 document (#191).
- Expression folders: **New folder** in the expression toolbar creates a
  folder at the end, and typing `/` first in an expression row turns that row
  into a folder, where the row was: what follows the slash is its name, and
  the folder holds no row until Enter opens one. Backspace at the start of
  the name of an empty folder turns it back into a row written with the name,
  as Backspace does for a note. Enter after the name of a folder opens
  a new first row in it, or goes to its first row when that one is empty; a
  collapsed folder opens. Either way the folder is
  named in place; its name may hold **bold**, *italic*, `code`, and
  mathematics between `$…$`, rendered like a note but without links, and is
  edited as written. A folder is renamed by clicking its name (or F2),
  and collapsed or expanded by its chevron. The indent of the rows of a
  folder is filled with the color of its header. Rows move into, within, and out of folders by dragging
  their handle, or by Alt or Shift with the arrow keys, Home, and End on the
  handle, and by Alt with the up and down arrows in the editor; focus stays
  on the moved row and its new position and folder are announced. A folder
  has the same handle: dragging it, or the same keys, moves the folder with
  every row it holds, between rows and past other folders. Folders all stay at
  the top level: the interface does not put a folder inside another one. The **×** of a folder, shown with its number of
  rows while the folder's row is hovered or holds focus, removes the folder
  and keeps its rows, which move to the level above. Enter inserts the new row in the same folder.
  A folder has an eye, which hides all its rows without changing their own
  eyes, and an appearance menu with an **Overwrite appearance** switch, off
  by default. While it is on, every row of the folder is drawn with the
  folder's color, opacity, and stroke, point, bivector, and ideal-point
  settings; the menu shows a section for each kind of object the folder
  holds, the rows' own menus are replaced by a note, and their own settings
  come back when the switch is off. Labels stay those of each row. Stored in
  canonical format version 10. An empty folder keeps its place among the
  rows and moves like any other, by its handle or by dragging; a folder
  emptied by moving or deleting its rows stays where it was, and a row
  walked down out of a folder shows below it. Stored in canonical format
  version 11 (`Folder.before`).
  Folders are structural only: values, appearance, and the draw order are
  unchanged, and forward references stay valid. Folders are stored in
  canonical format version 8 (`Item.folder`, the folder names from the root,
  and `Document.folders`, each `{ path, collapsed }`); creating, renaming,
  removing, and moving are undoable, and collapsing is saved with the
  document and shows unsaved changes but is not an undo step. Earlier
  documents open without folders (#83).
- Embed mode for presentations: a scene opened inside an iframe, such as an
  iframe block on Slides.com, shows only the canvas, filling the frame and
  following its size, without the header, notices, expression panel, library
  panel, or panel toggles. Free objects stay draggable and the viewport can be
  panned and zoomed, with **Zoom in**, **Zoom out**, and **Recenter view**
  kept; sliders are not shown in this mode. A discreet **Open in GAMUT** link
  opens the same scene in the full application in a new tab, and a
  **Fullscreen** button appears when the host allows it.
  Embed mode reads and writes no browser storage. `embed=1` in the scene-link
  fragment forces it outside an iframe and `embed=0` turns it off inside one;
  `theme=light|dark`, `lock=1`, and `bg=transparent` or `bg=rrggbb` (a
  background color without `#`) are optional display options, and unknown
  options are ignored. Links already pasted in presentations work unchanged
  (#215).

### Library

- The first run and the algebra switch open the algebra's showcase example,
  exactly as listed in **Examples**: each algebra definition names its
  showcase by identifier, the default algebra is an explicit choice, and the
  showcase rows that the definitions and the first-run document duplicated
  are gone. A switch now also takes the colors, labels, and folders of the
  example (#217).

- The library is a gallery: each graph of **My library** and each example is
  a card with a drawing of its scene (points, vectors, lines, areas, and
  connected point lists in their colors, framed on the objects), its name,
  and its actions; the cards of a folder sit under its header, two per row in
  the docked panel.
- **Examples** has eight more scenes after the PGA(2) samples of ganja.js,
  each opening with a note: VGA(2) *Vectors and products* and *Reflections
  and rotations*; PGA(2) *Points and lines*, *Distances and angles*,
  *Projection and rejection*, *Rotors and translators*, *Euler's line*, and
  *Desargues' theorem*. They are sorted by algebra, then by topic (Basics,
  Transformations, Constructions) (#270).

- The library is a panel docked on the right, opened and closed by
  **Library**, instead of a popover; the viewport resizes beside it. Below a
  window width of 720 pixels it opens over the viewport and closes on Escape.
  It is a labelled region: focus moves into it when it opens and returns to
  **Library** when it closes (#266).
- The panel has two sections. **My library** keeps every action of the
  library menu (open, rename, duplicate, delete, save as new graph, and the
  confirmations); an All / VGA / PGA filter replaces the grouping by algebra.
  **Examples** lists read-only example scenes shipped with the application:
  opening one shows it as a new, unsaved graph, and **Add to my library**
  stores a copy. The first examples are the VGA(2) and PGA(2) showcases (#266).
- In a temporary shared-scene session, **My library** states that browser
  storage is not used, and its **Add to my library** copies the scene into
  the library, opens the copy, and ends the session (#266).
- **My library** and **Examples** are organized in folders (#267). In My
  library, **+ New folder** and the **+** of a folder create nested folders,
  named in place; a folder can be renamed (F2 or ✎) and removed. Removing a
  folder that holds graphs deletes its graphs and subfolders after a
  confirmation in the panel that says how many graphs are deleted. A graph
  moves into or out of a folder with its **Move to folder** menu or by
  dragging it onto a folder, onto another graph, or onto the list for the top
  level; the move is announced and focus stays on the graph. Folders are
  listed by name before the graphs; the All / VGA / PGA filter stays and
  shows the folders that hold a graph of that algebra and those that hold no
  graph. Examples are in a
  fixed, read-only tree (`VGA(2)`, `PGA(2)`), and **Add to my library** stores
  the copy under the example's folder path, creating the folders that are
  missing. Collapsed folders are remembered per browser
  (`gamut.libraryCollapsedFolders`), except in a temporary shared-scene
  session, which writes nothing. The index keeps version 1: an entry gains an
  optional `folder`, the folder names from the root, and empty folders are
  stored under `gamut.library.v1.folders`; release 0.2.0 keeps every graph,
  and a graph it saves again moves to the top level.
- **Export library** in the library panel downloads the whole of My library
  as `gamut-library-YYYY-MM-DD.zip`: one canonical JSON document per graph,
  identical to its single-graph export, in directories that follow the
  library folders, and a `manifest.json` with the export time and each
  graph's path, name, identity, and last update. Characters that are unsafe in
  a file name are replaced and colliding names get a suffix; the documents
  and the manifest keep the real names. **Import library**, or dropping one
  `.zip` on the window, imports such an archive into a new top-level folder
  `Imported YYYY-MM-DD`, keeping its folders below it. An import never
  replaces a graph: a graph whose identity is already in the library gets a
  new one. Every document is validated like a single-file import; invalid
  entries are skipped and listed with their diagnostics in the panel. The
  archive is untrusted input: it is rejected as a whole, with a diagnostic and
  without writing anything, when it is over 32 MiB, holds more than 2,048
  entries, decompresses to more than 4 MiB for one document or 64 MiB in
  total, expands more than 64:1, or holds an unsafe, undecodable, or
  duplicate path, an encrypted entry, ZIP64, another compression method, or a
  checksum mismatch. The manifest is only a hint and is never trusted over
  the documents. The archive is read and written with the browser's
  `deflate-raw` streams, without a new dependency. Export stays available in
  a temporary shared-scene session; import does not, and says why (#268).
- A scene opened from a link no longer shows the “Temporary session. Changes
  are not saved automatically.” banner or its **Save local copy** button
  (#287). **Save**, with the dot that shows unsaved changes, does the same: it
  asks for a name, stores the scene in the library with a new identity, opens
  the copy, and ends the session. The name “Shared scene (temporary)” stays.

### Fixed

- The grey separators between rows and sections show in both themes: in the
  dark theme they had the color of the panels themselves. The dark theme
  also gains contrast: darker page and canvas, panels that stand out, and
  lighter secondary and dim text (#324).
- Dragging a row or a folder near the top or bottom of the expression panel
  scrolls it, faster closer to the edge, so a row can be carried from the
  bottom of a long list to its top (#319).
- Opacity now fades a point, and the base of a vector or a bivector, instead
  of leaving the drawn dot opaque; an object drawn as its label only leaves
  no handle in sight (#316).
- A rotated label turns about the centre of its text instead of the point it
  is aligned on, so it stays in place around its object (#316).
- A dashed or dotted line keeps its dashes in place when its width changes:
  the pattern grows around the foot of the perpendicular from the origin
  instead of sliding from the edge of the canvas (#317).
- A ring point no longer shows a small inner ring while it grows on hover
  (#317).
- Saving a graph while a slider animation plays now stops the animation and
  saves the values it stopped on, so the unsaved-changes dot disappears and
  stays hidden until the next change (#265).

## 0.2.0 - 2026-11-10

Release notes: [docs/releases/0.2.0.md](docs/releases/0.2.0.md); tag
[`v0.2.0`](https://github.com/eharquin/gamut/releases/tag/v0.2.0); acceptance
record: [PGA 2D Foundation](docs/acceptance/pga-2d-foundation.md) (manual
validation pending, #192).

### Scene sharing

- Added self-contained scene links carrying the canonical document, including
  sources, appearance, algebra, theme, and viewport.
- **Import**, **Export**, and **Copy link** are icon buttons in the header,
  left of the theme button and the settings cogwheel and drawn like them,
  with accessible names and tooltips; the settings menu no longer has a
  Document section (#249). **Copy iframe code** and its iframe snippet were
  removed: Slides.com accepts the plain HTTPS link in its iframe source field.
- A document opens by dropping its `.json` file anywhere on the window, through
  the same path as **Import**. An announced overlay shows while a file is
  dragged over the window; several files or a non-JSON file are rejected with
  a diagnostic and leave the current document unchanged.
- Shared scenes open as temporary sessions without reading or writing browser
  storage. An explicit **Save local copy** creates a new document identity;
  JSON export remains available when storage is blocked or a link is too large.
- Scene links use a versioned, integrity-checked envelope with bounded
  decompression. Links over 8 KiB display a compatibility warning; fragments
  over 64 KiB are rejected without generating a partial link.

### Product identity and compatibility

- Renamed the product from **MultiVector** to **GAMUT — Geometric Algebra
  Multivector Unveiling Tool**. Mathematical uses of *multivector*, stable
  `org.multivector.*` identifiers and browser storage keys remain unchanged.
- The repository moves to `eharquin/gamut` and the application to
  <https://eharquin.github.io/gamut/>. Former repository links redirect, and
  the former application URL forwards to the new one with its query and
  fragment; saved documents carry over, since both URLs share one origin.
- New downloads use `*.gamut.json`; existing `*.multivector.json` documents
  remain importable without a format or identifier migration.

### Scientific capabilities

- Added gather indexing for lists. `L[I]` accepts literal, referenced, range,
  broadcast, and otherwise computed index lists; it preserves order and
  duplicates, returns `[]` for an empty index list, and reports the position of
  an invalid index without returning a partial result.

- Added `%` as a common Euclidean scalar modulo operator in every registered
  algebra. It has the precedence and left associativity of `*` and `/`,
  broadcasts over lists, returns a grade-zero value, and reports a domain
  diagnostic for non-scalar operands or a non-positive modulus.

- Added the plane-based PGA(2) algebra `org.multivector.pga` under
  [PGA convention version 1](docs/specifications/pga-conventions.md): points,
  ideal points, and lines with `point`, `ipoint`, and `line`; meet, join
  through the explicit Hodge dual, incidence, Euclidean and ideal norms, and
  rotors, translators, motors, reflections, and glide reflections through the
  common operators; classification, projective descriptions with weight and
  scale, point markers, clipped lines, positioned ideal-point arrows with an
  optional marker on the line at infinity, and the line at infinity drawn as
  the ellipse inscribed in the viewport.

- Implemented the scalar functions of language section 10 — `abs`, `sqrt`,
  `log`, `asin`, `acos`, `atan`, `min`, `max` — and added `atan2(y, x)` as a
  compatible extension. Their names are reserved, arity is checked at parse
  time, values outside the real domain report a domain diagnostic, and the
  functions broadcast over lists. The PGA example shows the distance and angle
  read-outs they enable (`norm(A & B)`, `acos(Lu | M)`,
  `atan2((Lu ^ M).e12, Lu | M)`, `(M ^ A).e012`).

- Added the principal logarithm and square root of PGA(2) unit motors,
  `log(M)` and `sqrt(M)`, as an amendment of PGA convention version 1
  (section 8.1, PGA-013, PGA-014): the logarithm of a rotation is its centre
  weighted by minus the half-angle, that of a translator an ideal point, and
  `exp(t * log(M))` interpolates a motor. Non-unit, odd, and mixed arguments
  and the branch cut (scalar part −1) report a domain diagnostic instead of
  the values ganja.js returns; scalar arguments keep the section 10 functions.
  The PGA showcase gains a rotation about `A` from side `L` to side `M` and a
  slider that sweeps `B` onto `M`.

### Document and convention changes

- Canonical format version 5 adds `Appearance.idealPointDisplay` (`vector`,
  `ideal`, `both`); version 4 documents migrate with `vector`.
- Canonical format version 6 adds `Appearance.pointListDisplay` (`none`,
  `open-polyline`, `closed-loop`) and `Appearance.pointMarkersVisible`;
  version 5 documents migrate with `none` and visible markers.
- Canonical format version 7 prepares stroke, point, opacity, and label
  placement settings (#221, #222, #226) and the normalization modes (#185).
  Appearance adds `strokeStyle` (`solid`, `dashed`, `dotted`), `pointStyle`
  (`dot`, `ring`, `cross`, `plus`, `square`, `diamond`), `labelAnchor`
  (`auto` or one of eight positions), and numeric settings stored as source
  text, a number or a scalar expression, where an empty source selects the
  object kind's default: `strokeWidthSource`, `pointSizeSource`,
  `opacitySource`, `labelAngleSource`, `labelSizeSource`, and
  `labelDistanceSource`. Lists style their points and lines in separate
  `primitiveStyles` blocks, which replace `pointListDisplay` (now
  `points.connection`) and `pointMarkersVisible` (now `points.visible`).
  `Item.normalization` accepts `euclidean` and `ideal` besides `natural`.
  The style registry adds the `orange`, `teal`, `purple`, and `pink` ramps.
  Version 6 documents migrate with empty sources and the label anchored
  `top-right`, as before, and draw unchanged; new objects place their label
  automatically. The new settings are not drawn or editable yet, except those
  listed under Interface and accessibility.

### Interface and accessibility

- **? Expression reference** opens the reference under its band, inside the
  expression panel, instead of a modal dialog, so an example sits right
  under the rows being written and the canvas stays usable (#259). The band
  shows a chevron and the algebra badge and reports its state. The
  reference has sticky section titles and examples with their results and a
  **+** button that adds the example as a new expression. Escape inside it
  closes it. A
  handle above the band shares the panel height between the list and the
  reference, by pointer or Up and Down arrows; the height is a local
  preference. The clear-all cross moves to the bottom of the list.
- The reference has two categories, shown one at a time from a
  **General | VGA** (or **General | PGA**) tab bar at its top: **General**, true in every
  algebra, ending with a **Style** section listing the values the appearance
  menu takes; then the algebra's own tab, opening on the
  algebra's **Primitives** (each with how it is written, one short line and
  one or two examples to add with **+**, then the row's normalization
  choices) followed by its own values,
  properties, functions and positioning. Every entry is reduced to its
  syntax, one short line, and at most two examples; no default colors are
  listed.
- The algebra **i** dialog keeps only the algebra: signature, basis and
  metric, Cayley table, the algebraic reading of each object, sub-algebras,
  and mathematical notes. Default object colors, constructors, rendering
  notes, normalization behavior, and source spellings now live in the
  expression reference.
- A slider's play and pause button sits at the start of its slider row, left
  of the bar, as a disc tinted with the scalar's color; while playing it is
  a solid disc of that color. The actions column keeps an empty slot, so the
  appearance swatch stays aligned with the object kind.
- **Save as new graph…** in the Library menu saves the open graph as a new
  library graph under a new name, leaving the saved version of the open one
  untouched; the new graph becomes the open one.
- The canvas buttons that collapse the panel or switch to NoViz have no fill
  or border, like the viewport lock. In NoViz the expressions sit in a
  centred column, and scalar sliders and their bounds keep a usable width in
  a wide panel. The graph name sits against the Save button.
- The appearance swatch is centred on the object-kind line (Point, Line,
  Scalar…), and a hidden object's swatch is no longer crossed out: its
  crossed eye already shows the state.
- In NoViz, where nothing is drawn, a hidden expression is shown like the
  others; its hidden setting is kept and applies again with the canvas.
- The normalization popover, the Library menu and the appearance menu close
  on a press on the canvas, like the settings menu.
- A NoViz calculator mode: a button at the top left of the canvas collapses
  the canvas to the right and leaves the expression panel full width, and a
  button at the right edge of the panel brings the canvas back at the view it
  had in this session, as long as the same document stays open. Nothing is drawn, and position fields, visibility buttons, labels, the
  appearance menu, and the rendering settings are hidden while evaluation,
  scalar controls, history, and import and export keep working. NoViz is saved
  in the document (`visualizerId: null`, viewport `none`, positions off) and
  carried by exports and scene links. Undo and redo across an algebra change
  show each algebra with its own visualizer, in and out of NoViz. A document
  that cannot be drawn (one NoViz marker only, an unknown visualizer, or an
  unavailable interpretation) opens as the calculator, and **Show canvas**
  repairs it (#55).
- A button at the top right of the expression panel collapses it to the
  left so that the canvas fills the window; a button at the left edge of the
  canvas brings it back at its previous width. The choice is remembered in
  this browser, like the viewport lock, but is not part of the document,
  its export, or scene links. Opening a document without a canvas reopens a
  collapsed panel and moves focus left in the canvas to **Show canvas** (#234).
- A local library keeps several named graphs in the browser. **Save** stores
  the open graph under its name, asking for a name in the library menu the
  first time; in a shared-link session it saves a local copy. **Library**
  lists the graphs grouped by algebra with their last update, and offers New,
  Open, Rename, Duplicate, and Delete, with confirmations inside the menu. The
  header shows the open graph's name, editable in place, and a small dot in the text color on Save
  while the graph has unsaved changes; the browser tab shows the name too.
  Its buttons form three groups: the graph, the document file, the display.
  The previously saved document becomes the first graph of the library,
  without being overwritten first, even from a shared-link session. Save never
  overwrites another graph, reopening the open graph keeps its changes, and the
  list follows other tabs. Storage that is unavailable or full is reported
  without stopping the editor, and a damaged graph never hides the others
  (#212).
- A document that stored `view.positionEnabled: false` drew every object at
  the origin while its position fields and base drags still updated. Positions
  now switch off only without a visualizer (NoViz, #55): a document drawn on a
  canvas always applies its positions, and writing a position turns them on.
- In PGA, the normalization choice opens in a popover anchored to the row's
  norm button, like the appearance menu: a **Normalize** header with a close
  button, then off · auto · norm · inorm. It closes on a choice, Escape, or a
  click outside, and returns focus to the button. In VGA, which has one norm,
  the button switches between off and auto directly, with no menu.
- **Copy link** confirms a copied link with a brief notice instead of opening
  the link panel; the panel with selectable text only appears when the
  clipboard refuses the copy.
- The settings button shows a cogwheel. Beside it, a sun and moon button
  switches between the light and dark themes in one click; by default the
  application follows the system theme, which the settings menu still offers.
- The appearance menu is reworked (#216): the header shows the object kind,
  a visibility eye (the same setting as the row's eye), and the close button;
  titled sections fold from a chevron on their title. **Color** offers nine
  hues and the six shades of the selected hue; **Style** gathers the drawing
  settings (bivector shape, outline, orientation, ideal-point display) as
  named icon buttons and switches; a list gets one section per primitive type
  it holds, **Points** (with the connection) and **Lines**, each with its
  display switch; **Label** has its switch in the title. A scalar's
  **Animate** switch replaces the number or slider choice: on, the scalar is
  an animated slider with Once, Loop, or Ping-pong; off, a number field. A
  slider without animation keeps its display until the switch is used.
- Lines, vectors, bivector outlines, and ideal-point arrows can be drawn
  solid, dashed, or dotted, with a stroke width (#221). **Style** shows the
  three stroke icons and a **Width** field on one row; the bivector row
  appears with its outline, the ideal-point row while the direction arrow is
  drawn. Dashes and round dots grow with the width. **Opacity**, under the
  shades of **Color**, fades the fill and stroke of any drawn object together.
  Width and opacity take a number or a scalar expression such as `w`, so they
  follow a slider while it animates; a refused value (invalid text, unknown
  name, non-scalar or out of range) draws the default and shows a red line
  under the field. The **Lines** section of a list has its own **Style**:
  stroke, width, and orientation, independent of the item's stroke.
- A new line starts without its orientation; saved documents keep the
  orientation they store.
- Points can be drawn as a dot, ring, cross, plus, square, or diamond, with a
  size (#222). Each style keeps an outer shape of its own form, 10 / 4.5
  times the core at 20 % opacity, in place of the outer disk; the core grows
  into it on hover and while dragged, without animation under reduced motion.
  **Style** shows the six icons, then a **Size** field, a number or a scalar
  expression. The **Points** section of a list has its own **Style**: marker
  style and size, then the stroke and width of the links while the points are
  connected. A dot of default size draws as before.
- Labels are edited under their expression and placed from the menu (#226).
  While a label is shown, its text field sits under the expression, with the
  declared name as placeholder. **Label** keeps its switch in the title, then
  **Angle** and **Size**, then **Distance** beside a 3 × 3 position grid whose
  center is **Auto**: the label takes the first of the eight positions, from
  the top right clockwise, where it overlaps no other label and no point or
  handle of another object, and the top right when none is free. New objects
  place their label automatically; saved documents keep the top-right label.
  A list has no label any more: its Label section and the numbered labels of
  its elements are removed, and the elements keep their accessible names.
- The row's **norm** button chooses the normalization mode (#185): a click
  opens off · auto · norm · inorm under the expression, and choosing closes
  it. The button shows the active mode (auto, norm, inorm) in the accent
  color, or a grey "norm" when off; VGA offers off and auto only. Auto follows
  the interpretation's classification, so a PGA point whose weight is within
  the classification tolerance is normalized by `inorm` instead of a tiny
  `norm`; norm and inorm force their norm and leave the value unchanged, as
  unavailable, when it is zero. The unit badge follows the norm actually
  applied, so a normalized ideal point shows it.

- The settings menu is named **Settings** for assistive technology, since it
  also holds the document commands (Import, Export, Copy link).
- The file-drop overlay always hides when a drag leaves the window, even when
  the browser skipped a nested `dragleave` event.
- Coordinates written by the viewport are rounded to about one screen pixel,
  `round(log10(pixelsPerUnit))` decimals clamped from 0 to 8, instead of one
  tenth of a pixel. With about five units across the viewport, a double-click
  now creates `point(-0.96, -0.86)` instead of `point(-0.9553, -0.8645)`.
  Creation, drags, arrow-key moves, and their announcements share the rule;
  line coefficients keep a ten times finer step. Existing documents are
  unchanged until an object is moved.
- The expression reference follows the document's algebra and names it. A
  PGA(2) document lists `point(x, y)`, `point(x, y, w)`, `ipoint(x, y)`,
  `line(a, b, c)`, the blades `e0` to `e012` with the null `e0`, `A.inorm`,
  every coefficient extraction, `log(M)` and `sqrt(M)` for unit motors, and
  ideal-point positions and heads, and no longer shows VGA tuples, `vector`,
  or VGA norms. Every documented entry is evaluated by a test in its algebra.
- The visibility control is a grey eye that appears while its row is hovered
  or holds keyboard focus. A hidden object keeps its crossed eye visible, and
  touch screens always show the eye. The button keeps its accessible name and
  pressed state.
- A list of points can be connected as an open polyline or a closed loop
  from its appearance menu. Links join consecutive points in evaluated list
  order: a segment between two finite points, and the ray from a finite point
  towards an ideal point's direction. They keep the labels and follow the
  item's visibility and color; the point markers, ideal points included, can
  be hidden to show the links alone. Lists holding other entities
  keep independent markers.
- Scalar sliders can now animate concurrently through one shared animation
  loop. Each slider pauses, resumes, completes, or stops independently;
  concurrent motion remains one coherent history transaction, and Escape
  cancels the complete active playback session.

- Added algebra selection from the header capsule: its badge opens a menu of
  registered algebras, its `i` segment the algebra information; switching
  replaces the document with the selected algebra's showcase after
  confirmation, as one undoable entry. The PGA showcase is a triangle whose
  side lengths, oriented angle, height, and signed area are read from the
  norms of joins, the inner product and meet of two sides, the outer product
  of a side and a vertex, and the triple join, next to a movable literal
  line.
- Lines show a translucent halo on hover, optional orientation ticks on
  their positive side (the _Orientation visible_ appearance toggle), and,
  when their source is a literal `line(a, b, c)`, can be translated by
  dragging and rotated about the pressed point through a dashed normal handle
  of fixed screen length that preserves the scale `√(a² + b²)`; both gestures
  work from the keyboard.
- Compact blade names accept every generator of the active algebra, so an
  unavailable blade such as `e0` under VGA(2) reports an unknown-blade
  diagnostic at its span instead of an undefined name.

- Kept the viewport lock button in place while zooming: the zoom read-out
  is as wide as a toolbar command and longer values extend leftwards over the
  canvas instead of widening the toolbar.

- Made the viewport zoom read-out editable: typing a percentage such as
  `150`, `150%`, or `1.5E3%` and pressing Enter sets the scale around the
  viewport center, clamped to the zoom bounds, and any other text returns to
  100 %; Escape or leaving the field restores the read-out, and the field is
  read-only while the viewport is locked. VIEW2D-004 now states the bounds
  extended in #79.

- The viewport's `Reset view` control became `Recenter view`: it and the `0`
  key bring the origin back to the center at the current zoom, while `Home`
  still restores the origin at 100 %. Both announce what they did.

- Arrow keys on a focused handle now move the object by a round step that
  follows the zoom (0.1 at 100 %, ten times that with Shift; at least 7 screen
  pixels at every scale), and the announced position matches the rewritten
  source.

- A scalar slider's interval fields read as the inequality they set,
  `[min] ≤ a ≤ [max] step [s]`, instead of an `INTERVAL` label followed by
  three fields; in a narrow panel the step wraps below the inequality.

- Scalar sliders draw their track in the object's color at 20 %, and their
  thumb as the canvas base point, at the same size and object scale: a ring in
  the object's color with a white centre inside a 20 % aura. Hovering or
  dragging grows the ring to fill the aura while the centre keeps its size,
  and keyboard focus rings the thumb; the look is the same in every browser.

- Running scalar animations now reevaluate expression-valued interval bounds
  when their dependencies change. A reduced interval takes effect on the next
  frame, and an invalid interval stops playback instead of retaining stale
  bounds.

- Objects created by double-clicking the viewport are named with the first
  free letter, `A` to `Z`, then `A1` to `Z1` and so on, instead of `V1`, `V2`
  in VGA and `P1`, `P2` in PGA.

- The viewport's accessible name and canvas description follow the active
  visualizer: a PGA document is announced as a `Two-dimensional PGA viewport`
  whose description counts and describes its points, lines, ideal points, and
  line at infinity, and offers to create a point; VGA output is unchanged.

- Undoing or redoing a viewport gesture keeps focus in the viewport — on the
  canvas after a pointer drag, on the moved handle after an arrow-key move —
  instead of jumping to the last edited expression.

### Corrections

- A VGA(2) bivector built as an outer product of two vectors is drawn as the
  parallelogram they span whatever the operands are written as: list elements
  such as `L[0] ^ L[1]`, inline operands such as `(1, 0) ^ (0, 1)`, an outer
  product inside a list literal such as `[V1, V2, V1 ^ V2]`, and a reference
  to or index of such a bivector. A versor sandwich such as `R >>> L` carries
  the construction by transforming each side, so the parallelogram turns with
  the transformed vectors. The **From vectors** shape is offered for these
  rows (#85, #87).
- A list element computed from single values, such as `V1 ^ V2` in
  `[V1, V2, V1 ^ V2]`, inherits the position of its positioned operands like
  any other list element: their common position, or a position conflict when
  they disagree, instead of no position at the origin (#88).
- Where base handles coincide, the handle of the selected object is on top and
  takes the press: the object whose expression row has focus or the pointer,
  otherwise the last object moved in the viewport. The order holds while a
  handle has keyboard focus, so it never loses focus, and the tab order of the
  handles follows it. A base drag no longer links back to the anchor it
  started on: the anchor is taken only after the pointer has left it once, so
  a short drag separates coinciding or linked objects. A drag starts only after
  the pointer has moved 3 pixels, so a click on a linked base keeps its link
  (#100).
- PGA(2) position diagnostics no longer mention VGA vectors. A coordinate
  tuple such as `(1, 2)` reports that a position must evaluate to a Euclidean
  point, such as `point(1, 2)`, instead of an unsupported `vector` function;
  a position that evaluates to another kind, such as a line, reports that it
  must evaluate to a Euclidean point. VGA(2) messages are unchanged (#236).
- In PGA(2), the empty position of an ideal point evaluates to the origin
  point `e12`, where its arrow is drawn, instead of `0`: `J.position` is `e12`
  and `J.head` is `J + e12`, as the row shows. An empty VGA(2) position still
  evaluates to `0` (#235).
- The appearance menu stays inside the window: it is placed from its measured
  height, opens above its row when it does not fit below, scrolls inside when
  it is taller than the window, and follows its row when the window is
  resized or the expression list scrolls.
- A scalar whose value is computed, such as `t = 2*v*s - v`, no longer shows
  a disabled slider, interval fields, play button, or animation settings. A
  control stored while it was a literal stays dormant in the document and
  returns when the source is a literal again.
- Reading `position` or `head` on a PGA list, such as `L.position` for
  `L = [e01, e02]`, no longer blanks the application: inherited list
  positions are built in the active algebra's basis.
- List inspections name the blades of the active algebra, so a PGA list reads
  `[2e01 - e02 + e12, e12]` instead of showing `undefined` terms.
- Switching algebra gives the document the title and description of the
  example it loads, so a PGA(2) document no longer keeps the *VGA 2D Rotation
  Example* title or exports as `VGA-2D-Rotation-Example.gamut.json`.

## 0.1.0 - 2026-09-13

First stable release. Tag
[`v0.1.0`](https://github.com/eharquin/multivector/releases/tag/v0.1.0);
acceptance evidence in the
[VGA 2D Visual Workflow acceptance record](docs/acceptance/vga-2d-visual-workflow.md);
scope and limitations in the [release notes](docs/releases/0.1.0.md).

### Scientific capabilities

- Added the accepted VGA(2) foundation: owned multivector evaluation,
  versioned conventions, standard scalar/vector/bivector/rotor interpretation,
  geometric operations, rotors, lists, and positioned 2D visualization.
- Added natural normalization, scalar controls and deterministic playback,
  direct positioned-object manipulation, and dynamic base/head anchoring.
- Added a tolerance-aware VGA(2) classification policy so harmless
  floating-point leakage no longer changes an object's semantic kind, with
  an explicit "approximated" indicator when it is suppressed.

### Document and convention changes

- Established a closed canonical document format with local persistence,
  import/export validation, stable item identities, and independent value,
  position, appearance, control, and view state.
- Added persistent numerical display precision without changing mathematical
  values or classification.

### Corrections

- Preserved full binary64 round-trip precision when scalar controls rewrite
  authoritative source and made playback reach evaluated endpoints exactly.
- Kept vector-base manipulation available when bivector fills overlap it.
- Stopped browser default actions from leaking through viewport gestures:
  native text selection during manipulation and pans, page zoom on
  Ctrl+wheel and pinch, and selection or hit-testing of the panels while a
  gesture is held.
- Dropped a dragged expression row exactly where its indicator was shown.
- Removed the "Two-dimensional VGA viewport" tooltip shown over the canvas.

### Interface and accessibility

- Added persistent display, theme, object-size, viewport-lock, appearance,
  label, bivector-shape, border, and orientation controls.
- Added keyboard workflows, textual announcements, reduced-motion behavior,
  bounded clear interaction, and recorded VGA foundation accessibility checks.
- Added Alt+Arrow row movement from an expression field and on the reorder
  handle.
- Drew keyboard focus on viewport handles as an SVG ring shown for keyboard
  focus only, returned focus to the canvas after a pointer gesture, and kept
  the gesture cursor over the panels.
- Replaced font-dependent glyphs (settings gear, play and pause) with inline
  icons that render identically on every platform.

### Distribution

- Changed the public GitHub Pages deployment to publish only verified stable
  release artifacts while pull requests and `main` pushes retain production
  build validation; a maintainer may also deploy a chosen ref by hand for
  browser testing.
- Recorded the supported-browser matrix: current Chrome and Firefox on Linux
  desktops, Safari 17.6 on macOS 12.7; Edge, touch input, and mobile browsers
  are not claimed.

## Maintenance rules

- Pull requests add an Unreleased entry when they change a scientific
  capability, public document or convention, canonical format, compatibility,
  or material user workflow.
- Pure test refactors and internal maintenance need no entry unless they change
  verification guarantees.
- A release moves relevant Unreleased entries under a dated version heading,
  links the Git tag and acceptance record, and leaves a new empty Unreleased
  section.
