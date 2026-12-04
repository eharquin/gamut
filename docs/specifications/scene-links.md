# Self-contained scene links

Scene links carry a complete [canonical document](document-format.md) in the
URL fragment. They require no backend or stored document identifier.
[Gist links](#gist-links) are the short alternative: they name a GitHub Gist
that holds one graph or a whole project, and depend on GitHub instead. Use
the **Copy link** icon button of the header, after **Import** and **Export**
and before the theme and settings buttons. Clipboard denial leaves selectable text available for manual
copying.

## Version 1 envelope

```text
https://eharquin.github.io/gamut/#scene=1.deflate-raw.<sha256>.<base64url>
```

The `scene` key is literal and appears once. Its value has four dot-separated
fields:

1. Envelope version `1`, independent of `formatVersion` and `languageVersion`.
2. Encoding: `deflate-raw` (RFC 1951) or `json` (uncompressed UTF-8 JSON).
3. SHA-256 of the payload bytes, as 64 lowercase hexadecimal characters.
4. Payload bytes as canonical, unpadded base64url, with no whitespace.

The payload is the complete canonical JSON, including document and item
identities, algebra, interpretation, sources, controls, appearance, viewport,
and theme. JSON property order is canonicalized before compression. Equivalent
documents produce the same link in a given browser implementation. Different
conforming DEFLATE implementations may produce different valid compressed
bytes; document identity is defined by the decoded canonical JSON.

The encoder uses `CompressionStream('deflate-raw')`. It selects `json` when
compression would increase size or would exceed the 64:1 decoding ratio.
Compression and decompression use browser APIs; no compression dependency is
bundled. Library archives (STORE-017) reuse the same `deflate-raw` stream and
keep this statement true. Missing Web Crypto or compression support produces a textual
diagnostic and leaves JSON import/export available. SHA-256 detects corruption;
it does not authenticate the author, so the document is still untrusted input.

Unknown fragment options are ignored. The display options of
[embed mode](#embed-mode) (`embed`, `theme`, `lock`, `bg`) are read next to `scene`
and never change the canonical document, whose theme is preserved.

## Validation and limits

Before parsing the envelope or decoding its payload, enforce the
[64 KiB encoded fragment limit](limits-and-constants.md). This counts every
character after `#`, including unknown options. Then validate the version,
encoding, checksum syntax, and canonical base64url. Verify integrity before
decompression. Read decompressed output incrementally, enforcing both the
4 MiB decoded-byte limit and the 64:1 expansion ratio before assembling JSON.
Uncompressed payloads pass through the same strict UTF-8, duplicate-key,
migration, canonical schema, and resource-limit checks as JSON imports.
Resolve the algebra before displaying the shared document. A failed step
never supplies a partial document to the editor.

Links longer than 8 KiB (complete URL) produce a compatibility warning.
That is a warning threshold, not an asserted Slides.com limit. Oversized
fragments produce `LIMIT_SHARE_ENCODED_SIZE` and direct the user to JSON
export; they never produce a truncated link. The maximum URL accepted by
Slides.com's iframe field remains to be measured in an authenticated host
session. JSON export remains the archival alternative.

A scene link written by an earlier version opens migrated like any
document, with the status message of the document format specification
(#343); embed mode shows no message.

## Temporary sessions and storage

On initial navigation to a scene link, decode and validate before mounting the
editor. A valid shared scene never reads the active document, the viewport-lock
preference, or the collapsed-panel preference, and never writes browser storage, even during editing, import,
theme changes, or viewport manipulation. It therefore works with blocked or
partitioned storage. Edits do not rewrite the URL; copying another link
captures the current edits. Reloading the original URL reopens its original
scene.

An invalid link displays its diagnostic and retains the existing active
document when it can be restored, otherwise the normal initial example. This
fallback session also disables automatic writes. The application shows no
banner in a temporary session ([#287](https://github.com/eharquin/gamut/issues/287)):
the name “Shared scene (temporary)” and the dot on **Save** show that nothing
is stored. The header **Save** button explicitly stores the current document in
the local library under the name it asks for, with a new document identity,
and enables ordinary autosave after success. Before it
writes, and before **Open** or **New** in the library panel end the session,
the previously saved active document is stored in the local library if it is
not there yet, so that it is never overwritten; if that fails, the session
stays temporary. Opening the library panel reads storage but writes nothing.
The header shows “Shared scene (temporary)” as the graph name until then. It keeps the undo history and removes the scene
fragment from the address, so reloading opens the saved copy. A failed save retains the temporary session and JSON
export. No separate local-library implementation is introduced here.

### Library panel in a temporary session

The library panel (STORE-014) replaces the library menu of release 0.2.0.
In a temporary session it behaves as follows:

- **My library** lists the stored graphs and states that the open scene is
  temporary and not stored. Opening a graph ends the session as **Open**
  does above.
- Opening an example from **Examples** behaves like opening a library graph:
  the previously saved active document is stored in the library first when it
  is not there yet, then the example opens unbound from any library entry
  (STORE-015) and the session ends; if that write fails, the session stays
  temporary and the scene stays open.
- **Add to my library** in **My library** copies the scene. It is an explicit
  write and behaves like **Save**
  ([#266](https://github.com/eharquin/gamut/issues/266)): the previously saved
  active document is protected in the same way, then the scene is copied into
  the library with a new document identity, the copy opens, and the temporary
  session ends.
- **Add to my library** on an example copies the example, not the scene: the
  previously saved active document is protected in the same way, the copy is
  stored in the library with a new document identity, and the scene stays
  open, temporary, and unsaved; the active document and the address are not
  written ([#266](https://github.com/eharquin/gamut/issues/266)).
- **Import library**, and dropping a `.zip` file, are unavailable: they report
  that a temporary session does not write the library, and write nothing
  ([#268](https://github.com/eharquin/gamut/issues/268)). **Export library**
  only reads storage and stays available.
- Collapsing or expanding a library folder does not write its per-browser
  preference (STORE-016). Collapsing an expression folder changes the shared
  document like any other edit (DOC-013) and does not rewrite the URL.

## Gist links

Gist links (STORE-020, STORE-021, [#422](https://github.com/eharquin/gamut/issues/422),
[#428](https://github.com/eharquin/gamut/issues/428)) open graphs stored in a
GitHub Gist. They stay about 60 characters long whatever the size of the
graphs, at the cost of depending on GitHub's availability and on the gist not
being deleted. `#scene=` remains the self-contained form.

```text
https://eharquin.github.io/gamut/#gist=<id>
https://eharquin.github.io/gamut/#gist=<id>.<revision>
https://eharquin.github.io/gamut/#gist=<id>&file=<name>.gamut.json
```

- **Identifier.** `<id>` is the lowercase hexadecimal identifier of the gist,
  from its address. A link without a revision follows the latest revision of
  the gist; with the 40-hexadecimal revision it always shows that revision,
  which suits a thesis, a paper or a talk.
- **Graphs.** A graph is a file whose name ends with `.gamut.json`, as
  **Export** names it. Other files, such as a `README.md`, are ignored. A gist
  with one graph opens it. A gist with several graphs, or with a manifest, is a
  [project](#gist-projects).
- **File.** `file=<name>`, percent-encoded, names the graph to show. A name that
  is not a file of the gist, or not a graph, fails with its diagnostic.
- **Creating a gist.** The application has no GitHub sign-in and does not
  create gists. Export each graph as JSON and add the files to a gist at
  <https://gist.github.com>, or with `gh gist create *.gamut.json`. A public
  or a secret gist works: a secret gist is readable by anyone with its link.

### Retrieval and validation

The application reads `https://api.github.com/gists/<id>[/<revision>]` with
`fetch`, without credentials or referrer, in one request whatever the number of
graphs. A file the API marks `truncated` (above about 1 MB) is read from its
`raw_url`. Only `api.github.com` and `gist.githubusercontent.com` are read over
HTTPS; an address, or a redirect, to any other host fails with `GIST_HOST`.
The unauthenticated API allows 60 requests per hour per network address; a
project counts once.

Everything the gist gives is untrusted input. Each graph passes the checks of
a JSON import: the 4 MiB limit, enforced while a raw file is read rather than
after, strict UTF-8, duplicate keys, migration, the canonical schema, resource
limits, and an available algebra. The graphs of a gist may total at most
64 MiB, the limit of a library archive. A failed step never supplies a partial
document.

| Code | Cause |
|---|---|
| `GIST_LINK` | The identifier, the revision or the file of the link is malformed. |
| `SHARE_ENVELOPE` | The fragment holds both `scene` and `gist`. |
| `GIST_NOT_FOUND`, `GIST_REVISION_NOT_FOUND` | GitHub answers 404 for the gist or its revision. |
| `GIST_RATE_LIMIT` | GitHub's limit of unauthenticated requests is reached. |
| `GIST_NETWORK`, `GIST_UNAVAILABLE` | GitHub cannot be reached, or answers with another error. |
| `GIST_RESPONSE`, `GIST_HOST` | The response is not a gist, or comes from another host. |
| `GIST_NO_GRAPH` | The gist holds no `.gamut.json` file, or none that opens. |
| `GIST_FILE_NOT_FOUND`, `GIST_FILE_TYPE`, `GIST_FILE_INVALID` | The file the link names is missing, not a graph, or invalid. |
| `LIMIT_DOCUMENT_DECODED_SIZE`, `LIMIT_GIST_SIZE` | A graph exceeds 4 MiB, or the graphs together 64 MiB. |

Diagnostics that come from the network suggest JSON import as the fallback.

### Session

A gist link opens in a temporary session, exactly as a scene link does: it
neither reads nor writes browser storage until an explicit save, and **Save**
keeps a copy of the open graph and ends the session. Embed mode and its options
apply unchanged, and **Open in GAMUT** keeps the `gist` and `file` entries.
Unlike a scene link, an unchanged graph of a gist can be left without
confirmation, as an example can.

### Gist projects

A gist with several graphs opens as a project, named after the `title` of its
manifest, else the description of the gist, else “Shared project”. Its first
graph is shown, or the one `file` names, and a notice says where the others
are, followed by the migration notice of that graph when it has one. The header
names the open graph, followed by “(temporary)”. The library panel opens at
once, docked beside the graph, on a **Project** section, before **My library**,
that lists the graphs read-only, like **Examples**. Below 720 px, where the
panel would cover the graph, it stays closed until **Library** opens it.

In the **Project** section:

- Opening a graph of the project keeps the session temporary, writes nothing,
  and replaces the address with `#gist=<id>[.<revision>]&file=<name>`, so that
  the address names what is shown. Moving to another graph of the project
  discards the changes of the open one without asking; **Save** keeps a copy
  first. Leaving any other graph with changes, such as one of My library,
  still asks.
- **Add to my library** on a graph copies it into a folder named after the
  project.
- **Save project to my library** copies every graph into a new top-level
  folder named after the project, or a free variant of it, with the folders of
  the project, in one write that overwrites nothing (as `Imported` folders do,
  STORE-018). The open graph stays temporary.
- **Links to this project** gives the link that follows the gist and the link
  pinned to the revision shown.
- A graph that cannot be opened is listed with its diagnostic and the others
  open; the gist fails only when no graph opens.

Without a manifest, the graphs follow the order of their file names, with
numbers compared by value (`step-2` before `step-10`), at the root of the
project. An optional `gamut.project.json` file gives the title, the order and
the folders:

```json
{
  "version": 1,
  "title": "Thesis, chapter 2",
  "graphs": [
    "introduction.gamut.json",
    { "file": "step-1.gamut.json", "folder": ["Construction"] },
    { "file": "step-2.gamut.json", "folder": ["Construction"] }
  ],
  "folders": [["Exercises"]]
}
```

The manifest is only a hint, as the manifest of a library archive is
(SEC-011). Graphs it does not list follow those it lists, at the root. An
entry naming no graph of the gist, a folder that is not a valid folder path
nested at most seven levels deep, and a manifest that is not valid JSON or not
version 1 are reported in the **Project** section and ignored; none makes a
graph fail. Gists hold no directories, so folders come from the manifest only.
Embed mode opens the graph the link names, or the first, without the panel.

## Embedding and scope

The application generates no iframe snippet. Slides.com accepts a plain HTTPS
URL in its iframe source field, so the scene link is enough to embed a scene;
actual host integration and host-specific URL-length limits require a host
test ([Slides.com iframe documentation](https://slides.com/docs/iframe-blocks)).
An embedded link opens in [embed mode](#embed-mode). Viewport scalar sliders
belong to #190. Native slides, a `postMessage` API, and release-pinned hosting
are outside #213 and #215.
The browser compression format is specified by the
[Compression Standard](https://compression.spec.whatwg.org/).

## Embed mode

Embed mode (STORE-019, [#215](https://github.com/eharquin/gamut/issues/215))
shows a scene inside a presentation iframe with the canvas alone.

### Activation

Embed mode turns on automatically when GAMUT runs inside a frame
(`window.self !== window.top`; a top window that cannot be read counts as a
frame), so scene links already pasted in presentations need no change. The
fragment overrides the detection:

| Option | Effect |
|---|---|
| `embed=1` | Forces embed mode outside a frame, for testing in a tab. |
| `embed=0` | Turns embed mode off inside a frame: the full editor opens. |
| `theme=light` or `theme=dark` | Overrides the document theme for this view; the document is unchanged. |
| `lock=1` | Opens with the viewport locked: no pan or zoom by pointer, wheel, or keyboard, and no zoom controls, while objects stay draggable. |
| `bg=transparent` or `bg=rrggbb` / `bg=rgb` | Paints the page and the canvas without a background, or in that color, given as hexadecimal digits without `#`; any other value is ignored. Grid, axes, labels, and objects keep the theme colors. |

Options sit next to `scene`, in any order, for example
`#scene=1.deflate-raw.…&embed=1&lock=1`. They are read without decoding the
scene payload. Unknown options and unknown values are ignored without
error, and a repeated option counts by its first occurrence. The 64 KiB
fragment limit counts them. An `autoplay` option is not implemented: playback
state is not part of the document, and embed mode offers no control to pause
an animation (A11Y-004).

### What is shown

The viewport fills the frame and follows its size, at any frame size. There
is no header, notice, diagnostic banner, expression panel, library panel, or
panel toggle, and sliders are not shown until #190 places them in the
viewport. As a consequence, no animation can start in embed mode until #190
or an `autoplay` option exists.

Free objects stay draggable by pointer and keyboard. Base anchoring gestures
remain, since they are viewport manipulations: dragging a base onto another
object anchors it, Enter cycles the anchor candidates, and Delete or Backspace
unlinks an anchored base. The viewport can be panned and zoomed by pointer,
wheel, and keyboard unless `lock=1` is set; the viewport toolbar keeps
**Zoom in**, **Zoom out**, and **Recenter view**, for touch screens without
pinch zoom, and drops the lock, the square-canvas command, and the zoom field.
With `lock=1` the toolbar is hidden. Undo and redo shortcuts still apply.
Double-clicking the viewport creates nothing, and dropping a file opens
nothing.

Two discreet controls sit in the bottom-right corner, after the canvas in the
keyboard order:

- **Open in GAMUT**, a link that opens the full application in a new tab with
  the same `scene` entry, or the same `gist` and `file` entries, and no display option, so the scene opens as an
  ordinary temporary session. Edits made in the frame are not carried. It is
  absent without a `scene` entry, since the application would then open the
  viewer's own active document rather than what the frame shows.
- **Enter fullscreen** / **Exit fullscreen**, shown only when the host allows
  fullscreen (`document.fullscreenEnabled`, which an iframe grants with
  `allowfullscreen`). It toggles fullscreen for the whole page.

### Storage

Embed mode never reads or writes browser storage: no active document, library,
viewport-lock, panel, or reference preference. It works when storage is
blocked or throws. Without a `scene` entry it shows the default example and
writes nothing. A scene that fails validation shows a plain sentence with its
diagnostic code in parentheses, as an alert, with **Open in GAMUT**, instead
of falling back on the active document as the full editor does.
