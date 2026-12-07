# Language Functions and Editing Milestone

**Status:** Accepted (2026-12-07)
**Kind:** Product milestone
**Release:** [0.4.0](../../releases/0.4.0.md)
**Depends on:** Library and Expression Organization (release 0.3.0), whose
acceptance record is completed by [#272](https://github.com/eharquin/gamut/issues/272)
**Acceptance:** [Language Functions and Editing Acceptance Record](../../acceptance/language-functions-and-editing.md)
**Applies:** LANG-001 through LANG-009; ERR-001 through ERR-006; DOC-003,
DOC-013, and DOC-014; CMD-001 through CMD-008; SEC-001 and SEC-002;
A11Y-001 through A11Y-014; PGA-INT-005;
[language §3, §8, §10, and §11](../../specifications/language.md);
[document format §2.4, §4, and §6](../../specifications/document-format.md)
**Date:** 2026-11-30

## Objective

Make the expression language able to state a construction once and repeat
it: value operations become functions, a document declares its own
functions, and lists are reduced, compared, iterated, and mapped without one
row per step. Keep every earlier document working through the change of
language version, tell the reader when a document was migrated, and never
lose a stored document that a release cannot read. Make longer documents
easier to edit: paste many lines at once, delete a folder with its rows,
copy a folder into another graph, and overwrite a folder's appearance one
section at a time.

The milestone is judged on three properties as much as on its features:
language version 2 and canonical format 14 migrate every earlier document
without changing what it draws; the new language forms are bounded, so that a
document cannot make evaluation run without end; and the rest of the
`App.tsx` split lands without behavior change.

## Required workflow

A user, without developer tools, shall be able to:

- write `norm(A)`, `dual(A)`, `normalize(A)` and, in PGA(2), `inormalize(A)`,
  and open a 0.3.0 document whose `A.norm` reads as `norm(A)`, with a status
  message that names the rows rewritten;
- reduce a list with `min(L)`, `max(L)` and `sum(L)`, compare values with
  `<`, `<=`, `>`, `>=`, `==` and `!=`, and choose with `if(c, a, b)` and
  `sign(x)`;
- declare a function `f(x, …) = body` and call it from expressions, labels,
  and slider bounds;
- compute the states of a recurrence with `iterate(f, x0, n)` driven by a
  slider, and apply a function to lists with `map(f, L1, …)`, drawing a list
  of lists as separate point lists;
- paste a block of lines into an expression row and get one row per line in
  one undo step;
- delete a folder together with its subfolders and rows by holding
  **Delete folder** in its menu, copy a folder with **Copy folder** and paste
  it into another graph, and overwrite only the color, or only the settings
  of one kind of object, of the rows of a folder;
- reload after opening a document that this release cannot read, and find it
  kept rather than replaced by the example;
- drag a point of a heavy graph for a long time without the tab freezing;
- do all of the above by keyboard, with a screen reader, at 200 % zoom, and in
  a narrow window.

Propagated error envelopes and Float32/Float64 profiles
([#361](https://github.com/eharquin/gamut/issues/361)), recursion in declared
functions, lists of lists other than those `map` makes, nested folders in the
interface, mobile browsers and touch input
([#120](https://github.com/eharquin/gamut/issues/120)) are excluded.

## Completion criteria

- **LFE-001 — Value operations as functions:** Language version 2 writes
  value operations as functions under language §10, with `normalize` and
  `inormalize`, one function registry, and the reserved names of language §3.
  Version 1 sources are rewritten on load in every place a source appears,
  and a later language version is refused
  ([#342](https://github.com/eharquin/gamut/issues/342)).
- **LFE-002 — Reductions and conditionals:** `min`, `max` and `sum` of a list,
  comparisons, `if` and `sign` satisfy language §8 and §10, with diagnostics
  that name the failing element, exact comparisons, and an `if` that
  evaluates only the branch it selects
  ([#338](https://github.com/eharquin/gamut/issues/338),
  [#339](https://github.com/eharquin/gamut/issues/339)).
- **LFE-003 — Declared functions:** `f(x, …) = body` satisfies language §10
  (declared functions): calls with values and lists, recursion reported as a
  cycle, parameters that cannot shadow items, a call depth of at most 32, and
  calls from labels and slider bounds
  ([#340](https://github.com/eharquin/gamut/issues/340)).
- **LFE-004 — Iteration and mapping:** `iterate(f, x0, n)` and
  `map(f, L1, …)` satisfy language §10 and §11: the length is checked before
  the first step, a failing step fails the row with its index, and a list of
  lists is drawn as separate point lists and refused by every other operation
  ([#341](https://github.com/eharquin/gamut/issues/341),
  [#360](https://github.com/eharquin/gamut/issues/360)).
- **LFE-005 — Migration notice:** Opening a document written by an earlier
  version, from a file, the library, a scene link, or the autosaved working
  copy, announces the versions and the rows rewritten, and an archive import
  counts its migrated graphs ([#343](https://github.com/eharquin/gamut/issues/343)).
- **LFE-006 — Keeping a newer document:** A stored document this release
  cannot read is kept, nothing is saved over it until the graph is edited,
  and a release that reads it adds it to My library, under DOC-014
  ([#275](https://github.com/eharquin/gamut/issues/275)).
- **LFE-007 — Multi-line paste:** Pasting several lines into an expression row
  makes one row per non-blank line in one undo step, with notes for lines
  starting with `"`, no folder from a line starting with `/`, and the row
  limit enforced ([#336](https://github.com/eharquin/gamut/issues/336)).
- **LFE-008 — Folder editing:** Under DOC-013 and document format §2.4 and §6,
  a folder is deleted with its contents after a one-second hold of
  **Delete folder** in its menu, in one undo step
  ([#364](https://github.com/eharquin/gamut/issues/364)); copied to the
  clipboard and pasted into any graph with fresh identities, validated as an
  import ([#366](https://github.com/eharquin/gamut/issues/366)); and
  overwrites its rows' appearance section by section, every section on
  drawing as 0.3.0 did ([#376](https://github.com/eharquin/gamut/issues/376)).
- **LFE-009 — Numerical policies:** Each interpretation owns its
  classification tolerance and the coefficients hidden with residue; PGA(2)
  reads a far point or line as finite up to about `1E+9` units, under
  PGA-INT-005 and the PGA conventions
  ([#68](https://github.com/eharquin/gamut/issues/68)).
- **LFE-010 — Interface boundary and responsiveness:** The visualizer
  rendering, viewport navigation, direct manipulation, object selection, the
  library session, history focus, restore, and autosave leave `App.tsx`
  without behavior change ([#173](https://github.com/eharquin/gamut/issues/173));
  a long drag on a heavy graph schedules no state update per move when
  nothing changes ([#368](https://github.com/eharquin/gamut/issues/368)).
- **LFE-011 — Compatibility:** Format version 14 and language version 2
  migrate every earlier document, scene link, library entry, and archive;
  0.1.0, 0.2.0, and 0.3.0 documents open as regression fixtures and draw as
  before. The downgrade limitation is stated in the release notes.
- **LFE-012 — Accessibility and release:** The manual checklist of the
  acceptance record passes on the supported browsers on the release build;
  `npm run verify` passes on the release commit; and the package version,
  changelog, citation metadata, and release notes are updated together.

Completion claims a richer expression language and folder editing in the
supported desktop browsers, with every earlier document preserved, not a
general-purpose programming language.

## Decisions

The design questions of this milestone were decided in its issues: the
function forms and the reserved names in #342, the bounds of declared
functions and iteration in #340 and #341, the list of lists in #360, the
folder fragment and its clipboard formats in #366, and the master switch and
per-kind sections of the folder overwrite in #376. They are stated in the
specifications this milestone applies.
