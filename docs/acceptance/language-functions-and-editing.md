# Language Functions and Editing Acceptance Record

- **Issue:** [#378](https://github.com/eharquin/gamut/issues/378)
- **Release:** [0.4.0](../releases/0.4.0.md)
- **Milestone:** [Language Functions and Editing](../requirements/milestones/language-functions-and-editing.md)
- **Status:** Accepted, deprecated (2026-12-07)

This record tracks the evidence required to accept release 0.4.0. Automated
evidence is recorded from the issues of the milestone; a criterion stays
pending until its manual evidence on the release build (`npm run preview`) is
complete on the supported browsers. The deployed evidence follows
publication.

## Acceptance decision (2026-12-07)

This release is **accepted as published, and deprecated**. The evidence still
marked pending below was not collected: GAMUT is used through the online tool,
which serves the latest release, and the effort goes to validating that one.
From 0.6.7, a release is accepted after a manual check on Windows and on macOS
with Safari ([project workflow](../project-workflow.md#7-accept-a-release-and-deprecate-the-earlier-ones)).

## Acceptance matrix

| Criterion | Current evidence | Remaining evidence | Status |
| --- | --- | --- | --- |
| LFE-001 — Value operations as functions | Function forms, `normalize`, `inormalize` and the postfix diagnostics (`evaluateSource.test.ts`); version 1 sources rewritten in items, positions, slider bounds, appearance sources and labels (`migrateLanguage.test.ts`, 4 tests; `canonicalDocument.test.ts`); shipped examples in language version 2 (`examples.test.ts`); [#344](https://github.com/eharquin/gamut/pull/344) | Manual checklist | Automated evidence ready; manual validation pending |
| LFE-002 — Reductions and conditionals | `min`, `max`, `sum` with element diagnostics (`evaluateSource.test.ts`, `evaluateDocument.test.ts`, `pgaDefinition.test.ts`); comparisons (`comparison.test.ts`, 5 tests); `if` and `sign`, branch selection and lists (`conditional.test.ts`, 10 tests); [#345](https://github.com/eharquin/gamut/pull/345), [#346](https://github.com/eharquin/gamut/pull/346) | Manual checklist | Automated evidence ready; manual validation pending |
| LFE-003 — Declared functions | Calls, lists, cycles, parameter names, depth 32 (`userFunctions.test.ts`, 14 tests); function rows, signature, nothing drawn (`userFunctionRows.integration.test.tsx`); labels and slider bounds (`evaluateDocument.test.ts`); expression reference (`expressionReference.test.ts`); [#347](https://github.com/eharquin/gamut/pull/347) | Manual checklist | Automated evidence ready; manual validation pending |
| LFE-004 — Iteration and mapping | `iterate` lengths, failing step index, slider-driven count (`iterate.test.ts`, 11 tests); `map` over one and several lists, lists of lists, `LANG_NESTED_LIST`, `LANG_FUNCTION_ARGUMENT` (`map.test.ts`, 12 tests); inner lists drawn separately (`renderedAppearance.test.tsx`); [#348](https://github.com/eharquin/gamut/pull/348), [#363](https://github.com/eharquin/gamut/pull/363) | Manual checklist | Automated evidence ready; manual validation pending |
| LFE-005 — Migration notice | Versions and rewritten rows recorded, notice text (`migrationNotice.test.ts`, 5 tests); imported file, autosaved working copy and scene link (`migrationNotice.integration.test.tsx`, 3 tests); archive count (`libraryArchive.test.ts`); [#350](https://github.com/eharquin/gamut/pull/350) | Screen-reader check | Automated evidence ready; manual validation pending |
| LFE-006 — Keeping a newer document | Kept stored document, nothing saved until an edit, added to My library by a release that reads it (`keepNewerDocument.integration.test.tsx`, 9 tests; `documentStorage.test.ts`, 8 tests); [#351](https://github.com/eharquin/gamut/pull/351) | Reload the deployed application over a stored document of a later format | Automated evidence ready; manual validation pending |
| LFE-007 — Multi-line paste | Line splitting, notes, `/` lines (`pastedLines.test.ts`, 8 tests); rows after the pasted row and in its folder, one undo, the row limit (`pasteLines.integration.test.tsx`, 7 tests); [#349](https://github.com/eharquin/gamut/pull/349) | Manual checklist | Automated evidence ready; manual validation pending |
| LFE-008 — Folder editing | Deletion with contents, sections, nesting, canonical order, format 13 → 14 migration and validation (`expressionFolders.test.ts`, 53 tests); hold to delete from the menu, section switches, master switch, locked sections (`expressionFolders.integration.test.tsx`, 26 tests); folder fragments, validation, language migration, paste refusals (`folderFragment.test.ts`, 14 tests); copy and paste through the clipboard (`folderClipboard.integration.test.tsx`, 5 tests); [#370](https://github.com/eharquin/gamut/pull/370), [#374](https://github.com/eharquin/gamut/pull/374), [#375](https://github.com/eharquin/gamut/pull/375), [#377](https://github.com/eharquin/gamut/pull/377) | Copy and paste between two browsers; manual checklist | Automated evidence ready; manual validation pending |
| LFE-009 — Numerical policies | PGA(2) weight tolerance, far points and lines, normalized meets (`pga2Interpretation.test.ts`, 11 tests); residue omission by classification (`formatNumber.test.ts`, 11 tests); [#362](https://github.com/eharquin/gamut/pull/362) | None beyond the release checklist | Automated evidence ready |
| LFE-010 — Interface boundary and responsiveness | Extractions merged: scene layout and drawing ([#352](https://github.com/eharquin/gamut/pull/352)), direct-manipulation edits ([#353](https://github.com/eharquin/gamut/pull/353)), viewport navigation ([#354](https://github.com/eharquin/gamut/pull/354)), object selection and manipulation ([#355](https://github.com/eharquin/gamut/pull/355)), library session ([#357](https://github.com/eharquin/gamut/pull/357)), history focus, restore and autosave ([#358](https://github.com/eharquin/gamut/pull/358)); `App.tsx` 3,474 lines at `v0.3.0`, 2,144 at the release branch; no state update per unchanged drag move (`useAutosave.test.ts`, `useObjectSelection.updates.test.ts`, [#369](https://github.com/eharquin/gamut/pull/369)); performance baseline on versioned graphs ([#373](https://github.com/eharquin/gamut/pull/373)) | Long drag on a heavy graph on the deployed application | Automated evidence ready; manual validation pending |
| LFE-011 — Compatibility | Migrations from format 1 to 14 and language 1 to 2, byte-stable (`canonicalDocument.test.ts`, `expressionFolders.test.ts`); shipped examples and benchmark graphs in the current format (`examples.test.ts`, `bench/graphs.test.ts`); downgrade limitation in the [release notes](../releases/0.4.0.md) | Open 0.1.0, 0.2.0 and 0.3.0 documents, a 0.3.0 scene link and a 0.3.0 library on the deployed application | Automated evidence ready; manual validation pending |
| LFE-012 — Accessibility and release | `npm run verify` passed on the release commit `c8bb794` (typecheck, lint, 100 test files, 1813 tests, build); release workflow [46323433178](https://github.com/eharquin/gamut/actions/runs/46323433178) verified and deployed `v0.4.0` | Manual checklist below on the supported browsers; release checklist below | Automated evidence ready; manual validation pending |

## Specification ownership

Issue #378 owns this record, the milestone document, and the prefix registry
entry. Feature issues update the specifications of their own behavior; #378
checks them before acceptance.

- [ ] Language §3 reserved names, §8 comparisons, §10 functions, declared
  functions, bounded iteration and mapping, §11 lists of lists (#338–#342,
  #360).
- [ ] Document format §2.4 folder overwrite sections, §4.1 version 14 row,
  §6 folder fragments, and the language migration (#342, #366, #376).
- [ ] DOC-013 and DOC-014 (#275, #364, #366, #376).
- [ ] PGA conventions, classification section, and PGA-INT-005 (#68).
- [ ] User documentation: README and the in-app expression reference
  (functions, iteration, `map`).

## Supported-browser and environment record

Record exact versions. A browser that cannot be tested is listed as untested
and is not claimed as supported merely because it is expected to work. The
0.3.0 statement is the starting point: current Chrome and Firefox on Linux
and Safari on macOS.

| Browser | Version | Operating system | Pointer or input setup | Result |
| --- | --- | --- | --- | --- |
| Google Chrome | — | Linux | Mouse | Pending |
| Mozilla Firefox | — | Linux | Mouse or trackpad | Pending |
| Safari | — | macOS | Trackpad | Pending |
| Microsoft Edge | — | — | — | Untested; not claimed |

- Tester:
- Test date:
- Revision tested (release build, `npm run preview`):

## Manual workflow checklist

To be completed on every browser in the table above, on the release build.

- [ ] Open a 0.3.0 document that uses `A.norm` and `A.dual`: the status
  message names the rows rewritten and the versions; the rows read
  `norm(A)` and `dual(A)` and draw as before; saving writes format 14.
- [ ] Write `normalize(A)` in VGA(2) and `inormalize(P)` in PGA(2); write
  `A.norm` and read the diagnostic that names the function.
- [ ] Write `min(L)`, `max(L)`, `sum(L) / 3` on a list of points, a
  comparison, `if(u != 0, u / abs(u), 0)` at `u = 0`, and `sign(x)`.
- [ ] Declare `f(x) = x * x` and call it from a row, a label `${f(2)}` and a
  slider bound; declare a recursive function and read the cycle diagnostic.
- [ ] Write `path = iterate(step, O, n)` with a slider on `n` and move the
  slider; write `map(place, Mk)` and see one shape per motor, a list of lists
  drawn as separate point lists.
- [ ] Paste five lines, one starting with `"` and one with `/`, into a row:
  five rows in the row's folder, a note, no folder, and one undo removes them.
- [ ] Hold **Delete folder** in a folder's menu: released early nothing
  happens, held one second the folder goes with its rows, and one undo brings
  them back; with the keyboard, hold Enter.
- [ ] **Copy folder** in one graph and paste it with Ctrl+V or ⌘V into a graph
  in another tab and another browser; read the summary; paste again and get
  `Name 2`; paste into an expression and get its sources one per line.
- [ ] In a folder of vectors and lines, turn on **Color** only: every row takes
  the color and keeps its stroke, the master switch is mixed, and a row's
  menu shows **Color** disabled naming the folder; turn on **Vectors**: only
  the vectors change; turn the master off and on.
- [ ] Store a document of a later format (`formatVersion` 15) as the active
  document and reload: the status message says why it cannot be restored,
  opening and leaving the page saves nothing, and the first edit keeps it
  before saving the new graph (#275).
- [ ] Drag a point of the `pga-sdf-marching` benchmark graph for half a
  minute: the drag stays fluid and the tab does not freeze.
- [ ] Open the 0.1.0, 0.2.0 and 0.3.0 regression documents and a 0.3.0 scene
  link unchanged; open a 0.3.0 library and find every graph.
- [ ] Repeat the keyboard, focus, accessible-name, screen-reader, 200 % zoom,
  and reduced-motion checks for function rows, the folder menu with its
  section switches and **Delete folder**, the paste summary, and the
  migration notice.

## Release checklist

- [ ] Every issue of the [0.4.0 milestone](https://github.com/eharquin/gamut/milestone/5)
  is closed but this one, and the 0.3.0 record is complete (#272).
- [x] `npm run verify` passes on the release commit (`c8bb794`).
- [x] The package version, `CHANGELOG.md`, `CITATION.cff`, and
  [release notes](../releases/0.4.0.md) are updated together; the release
  notes state the downgrade limitation ([#379](https://github.com/eharquin/gamut/pull/379)).
- [ ] This record and the milestone status are changed to **Accepted** only
  after all required evidence is present.
- [ ] After publication: the release workflow run, deployed URL, revision,
  tester, and date are recorded below, and the documented workflow is
  repeated on the deployed application.

- Workflow: [46323433178](https://github.com/eharquin/gamut/actions/runs/46323433178) (verify and deploy, both successful)
- Deployed URL: <https://eharquin.github.io/gamut/>
- Revision: `v0.4.0` (`c8bb794`)
- Tester and date:
