<p align="center">
  <img src="docs/images/banner.svg" alt="cryptpad-craft: CryptPad's office suite powered by ArtCraft's Craft apps" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0-or-later" src="https://img.shields.io/badge/license-AGPL--3.0--or--later-6366f1"></a>
  <a href="https://github.com/cryptpad/cryptpad"><img alt="CryptPad 2026.10.2" src="https://img.shields.io/badge/CryptPad-2026.10.2-0d9488"></a>
  <a href="#the-apps"><img alt="7 Craft apps" src="https://img.shields.io/badge/Craft%20apps-7-a855f7"></a>
  <a href="#tests"><img alt="End-to-end tests: 66 of 66" src="https://img.shields.io/badge/end--to--end%20tests-66%2F66-16a34a"></a>
  <a href="#privacy"><img alt="No telemetry" src="https://img.shields.io/badge/telemetry-none-334155"></a>
</p>

<p align="center"><b>English</b> · <a href="README.fr.md">Français</a></p>

CryptPad ships its office suite through OnlyOffice, which is heavy to install and
optional since 2024. The Craft apps are open-source office editors written in Rust
that run in the browser through WebAssembly and read and write `.docx`, `.xlsx` and
`.pptx` natively. **cryptpad-craft plugs them into CryptPad**: the three office
entries of the Drive open a Craft editor and four other Craft apps become new document
types, while everything else stays CryptPad's: the Drive, sharing, access rights,
passwords, history, templates and end-to-end encryption.

<p align="center">
  <img src="docs/images/drive-new.png" alt="The CryptPad Drive with its New menu: Document, Spreadsheet, Presentation, PDF, Video editing, Interface design and CAD drawing" width="100%">
</p>

## The apps

| CryptPad app | Editor | Stored as |
|---|---|---|
| Document | [WordCraft](https://github.com/storytold/wordcraft) | `.docx` (also `.odt`, `.rtf`) |
| Spreadsheet | [GridCraft](https://github.com/storytold/gridcraft) | `.xlsx` |
| Presentation | [DeckCraft](https://github.com/storytold/deckcraft) | `.pptx` (or DeckCraft's own `.deckcraft`) |
| PDF *(new type)* | [PdfCraft](https://github.com/storytold/pdfcraft) | `.pdf` |
| Video editing *(new type)* | [FilmCraft](https://github.com/storytold/filmcraft) | `.fcproj` project + media from the Drive |
| Interface design *(new type)* | [FigCraft](https://github.com/storytold/figcraft) | `.figcraft` |
| CAD drawing *(new type)* | [CADCraft](https://github.com/storytold/cadcraft) | `.dxf` (also `.dwg`) |

<table>
  <tr>
    <td width="50%"><img src="docs/images/document.png" alt="A handbook open in WordCraft inside CryptPad"><p align="center"><b>Document</b> · WordCraft</p></td>
    <td width="50%"><img src="docs/images/spreadsheet.png" alt="A budget workbook open in GridCraft inside CryptPad"><p align="center"><b>Spreadsheet</b> · GridCraft</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/presentation.png" alt="A slide deck open in DeckCraft inside CryptPad"><p align="center"><b>Presentation</b> · DeckCraft</p></td>
    <td><img src="docs/images/pdf.png" alt="A newsletter PDF open in PdfCraft inside CryptPad"><p align="center"><b>PDF</b> · PdfCraft</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/video.png" alt="A video project in FilmCraft using images and a sound from the CryptPad Drive"><p align="center"><b>Video editing</b> · FilmCraft, with media from the Drive</p></td>
    <td><img src="docs/images/design.png" alt="An interface mock-up open in FigCraft inside CryptPad"><p align="center"><b>Interface design</b> · FigCraft</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/cad.png" alt="An apartment floor plan open in CADCraft inside CryptPad"><p align="center"><b>CAD drawing</b> · CADCraft</p></td>
    <td><img src="docs/images/open-in.png" alt="Right-click on a PDF in the Drive: Open in PDF"><p align="center"><b>Open in …</b> from the Drive</p></td>
  </tr>
</table>

## How it works

<p align="center">
  <img src="docs/images/architecture.svg" alt="In the browser, CryptPad hosts a sandboxed frame where the integration talks to a Craft app through its host bridge; saved files are encrypted in the browser and stored as encrypted blobs on the server" width="100%">
</p>

- **Storage, end-to-end encrypted.** A pad holds only a small JSON document. Each
  save is a complete office file, encrypted in the browser and uploaded as a blob
  *linked* to the pad, exactly like OnlyOffice checkpoints. The last 10 versions are
  kept. The server only ever sees encrypted blobs.
- **Same data layout as OnlyOffice** (`content.hashes`), so CryptPad's own tools keep
  working: password change, history trimming, deletion of the pad and of its files,
  storage accounting.
- **The editor** runs in a same-origin iframe inside CryptPad's sandbox, using the
  Craft apps' host bridge (`?host=parent`): the app opens the file it is given and
  hands back every file it saves.
- **Saving.** Ctrl+S in the editor creates a version. A modified document is also saved
  automatically a few seconds after the change, and when the tab goes to the background;
  close automatic saves by the same person replace each other, so the history keeps
  meaningful versions. The state shown under the title is the file's own (*Unsaved
  changes*, *Saving…*, *Saved at …*), not just the pad's, and leaving the page with
  unsaved changes asks for confirmation and starts the save. Exports (PDF, PNG, CSV…)
  are downloaded, never stored as versions.
- **Several people at once: one editor at a time.** The Craft apps have no real-time
  co-editing, so the integration lets one person edit at a time and the others follow.
  The first person who changes the document holds the pen, and everyone sees under the
  title who is editing. The others follow live (each autosave reaches them within
  seconds, opened in place without reloading the editor in Document, Spreadsheet,
  Presentation and CAD drawing) and their editor is locked meanwhile; *Ask to edit* gets the holder's changes
  saved, then the pen passes. The pen is released after a minute without changes, or
  when its holder leaves. This travels on CryptPad's encrypted cursor channel and never
  enters the document. If two people still change the document at the same moment, the
  first one keeps the pen and the other is told that their changes wait for their turn.
  Real-time co-editing remains the goal ([#6](https://github.com/gbuyssens/cryptpad-craft/issues/6)):
  it needs live sessions in the Craft apps, proposed to run over CryptPad's encrypted
  channels.
- **Read-only links** open the document without the ability to save (WordCraft and
  DeckCraft start in their reading views).
- **Drive features**: *Import* (`.docx`, `.doc`, `.odt`, `.xlsx`, `.ods`, `.csv`,
  `.pptx`, `.ppt`…), *Export* and *Download* return the stored file; templates work.
  A file already uploaded to the Drive opens in a Craft app with right-click → *Open in …*
  or from the file viewer's *File* menu: CryptPad files are immutable, so this creates an
  editable copy and leaves the original untouched. PDFs open directly in PdfCraft when
  double-clicked; saving there stores a copy in the Drive.

Only two of CryptPad's files change: the boot script of `www/{doc,sheet,presentation}/index.html`
and `inner.html` is pointed at the integration. The outer boot script is CryptPad's generic one
plus one pad attribute, `linked`: without it, CryptPad's worker re-reads these three types of pads
when storing them in the Drive (looking for an OnlyOffice channel) and closes the editor's
realtime channel in the process, so nothing would ever be saved. The build fails if those lines
change upstream, rather than producing an instance that silently loads OnlyOffice.

## Video editing with media from the Drive

A *Video editing* document is a FilmCraft project (`.fcproj`, versioned like the other
documents) plus a list of **references to files in your Drive**; media are never copied.

- **File › Add media from the Drive** opens CryptPad's file picker (video, audio, images).
- When the project opens, its media are decrypted in the browser and handed to FilmCraft
  under a stable name *before* the project, so nothing shows as offline.
- **Exports go to your Drive** (videos, frames, sounds), not to the download folder.
- Right-click a video, sound or image in the Drive → *Open in Video editing* creates a
  project that already contains it.
- Limits of FilmCraft's web build 0.21: **no MP4 export** (its H.264 encoder needs a thread
  pool the browser does not provide; no H.265 encoder): export video as QuickTime
  (ProRes, MJPEG, DNxHR) or GIF, sound as WAV, MP3 or AAC. A file is limited to 512 MB.
  If a referenced file is deleted from the Drive, the project shows it as missing.

## Privacy

The point of CryptPad is that the server never sees your documents. This integration
keeps it that way:

- files are encrypted and decrypted in the browser; the server stores encrypted blobs;
- the Craft apps run entirely in the browser and make **no network request** of their
  own (no telemetry, no update check). Even if they tried, CryptPad's office CSP only
  allows connections to the instance's own two origins;
- links in the apps (Discord, About…) only open when clicked.

CryptPad itself contacts `accounts.cryptpad.fr` once at each start unless
`blockDailyCheck: true` is set in `config.js`: the switch in the admin panel only
applies once the server has loaded its decrees, after that first call.

## Adding a Craft app

Every app is described in `craft/types.json`; `craft/register-types.js` turns it into a
CryptPad document type at build time (pages, *New* menu entry, icon, labels, access
rules, OnlyOffice-like handling for password changes and templates).

```json
{
  "type": "pdfcraft",          "craft": "pdfcraft",      "appLabel": "PdfCraft",
  "label": { "en": "PDF", "fr": "PDF" },                 "icon": "file-type",
  "ext": "pdf", "stored": ["pdf"], "imports": ["pdf"],
  "firstVersion": "import",    "control": true,          "saveCmd": null
}
```

- `firstVersion`: how a new document gets its first version: `saveAs` (the app accepts a
  file name), `saveBytes` (the app returns its bytes) or `import` (the user opens a file
  from the Drive or imports one);
- `control`: the app only exposes `window.<app>` with `?control`;
- `saveCmd`: command used for autosave (`null`: Ctrl+S only);
- `readView`: command run for read-only links; `icon`: a Lucide icon shipped with CryptPad;
- `mediaImport`: the app assembles media (FilmCraft): accepted files other than the
  document join the project, exports are stored in the Drive;
- `notice`: an `i18n.js` key shown once as an information banner;
- `hostParams`: parameters added to the app's URL (FigCraft: `save=managed`, confirmed saves);
- `saveAsCmd`: the app's "save as" command, `$name` being the file name (default `file.saveAs`);
- `afterOpen`: a command run after a file is opened, whose output is ignored (CADCraft names
  the drawing with `saveas` so that its quick save works);
- `busyCheck`: a command whose numeric answer, when above zero, postpones the autosave
  (CADCraft: `getvar CMDACTIVE`, so that a drawing command in progress is not interrupted);
- `replaceOpen`: how the app opens a new version in place of the current one, so that
  following someone's edits needs no reload. Either a document list and a close command
  (`{"list": [cmd, params], "items": key or null, "key": "id", "close": [cmd, {"id": "$id"}]}`:
  WordCraft, GridCraft), or the commands that close the previous document once the new one
  is shown (`{"after": [[cmd, params], …]}`: DeckCraft, CADCraft). Without it, or when a step
  fails, the editor is reloaded. Upstream request for a generic way:
  [storytold/craft-libs#4851](https://github.com/storytold/craft-libs/issues/4851).

`firstVersion` can also be `app`: the user creates the file in the app (or opens one from
the Drive) and its first save becomes version 1 (FigCraft, which has no scripting API in the
browser).

Not integrated: **LightCraft**, whose experimental web build keeps its photo library unencrypted
in the browser's own storage and documents no host bridge; **PhotoCraft, VectorCraft,
SoundCraft, DesignCraft, EffectCraft, TextureCraft**, which have no host bridge yet.

Then add the app's web build to `craft/versions.txt`. Only apps that implement the Craft
host bridge (`?host=parent`) can be added this way.

## Install

Requirements: a working CryptPad instance run with Docker (official image), and
browsers with WebGL2 or WebGPU.

1. Build the image (it downloads the Craft web builds from their GitHub releases
   and checks their SHA-256):

   ```sh
   git clone https://github.com/gbuyssens/cryptpad-craft
   cd cryptpad-craft
   docker build --build-arg CRYPTPAD_VERSION=2026.10.2 -t cryptpad-craft:2026.10.2 .
   ```

   The build prints the OnlyOffice version CryptPad expects, e.g.
   `CryptPad attend onlyOffice.availableVersions = ['v9']`.

2. In your instance's `config/config.js`, add:

   ```js
   onlyOffice: { availableVersions: ['v9'] },
   ```

   CryptPad only shows Document, Spreadsheet and Presentation when the server
   announces this version. Nothing from OnlyOffice is installed or loaded.

3. Use `cryptpad-craft:2026.10.2` instead of `cryptpad/cryptpad:version-2026.10.2`
   in your `docker-compose.yml` and restart.

If your image adds its own layers (an SSO plugin, for example), start them
`FROM cryptpad-craft:<version>`.

### Behind a reverse proxy

Nothing is required. The Craft apps are served by CryptPad under
`/common/onlyoffice/craft/`, a path that already gets CryptPad's office CSP
(`unsafe-eval` is needed to compile WebAssembly). The `.wasm` files are
pre-compressed (Brotli and gzip); keep `Accept-Encoding` passed through and do not
recompress `Content-Encoding` responses. WordCraft's `.wasm` is about 70 MB, 15 MB
compressed, cached by the browser afterwards.

## Upgrading

- **Craft apps**: edit `craft/versions.txt` (version and SHA-256 of
  `<app>-web-<version>.zip`, published in each release's `SHA256SUMS.txt`), rebuild.
- **CryptPad**: rebuild with the new `CRYPTPAD_VERSION`, run the tests, and check the
  value printed for `onlyOffice.availableVersions`.

## Tests

`tests/e2e/lancer.sh <image>` starts a throw-away CryptPad without network access,
registers a test account and checks in headless Chromium:

- Document, Spreadsheet and Presentation: creation of version 1, typing and saving,
  reload (the reloaded file contains the text), a second tab following a new version,
  the conflict banner, a read-only link, and the Drive export;
- PDF: a new document from a Drive file, and an older PDF of the Drive opening in PdfCraft;
- *Open in …* from the Drive;
- Video editing: media added from the Drive, reopening without duplicates or missing
  media, an export stored in the Drive;
- Interface design and CAD drawing: first version, save, reload.

Screenshots and a JSON report land in `tests/e2e/sortie/`.

`SCRIPT=captures.py tests/e2e/lancer.sh <image>` regenerates the screenshots of this README
(English interface, demo content) in the same throw-away instance.

`tests/sonde/` holds a minimal host page and the probe scripts used to observe each
Craft app's host bridge outside CryptPad: start there before adding an app.

## Limits

- The Craft apps are **alpha** software. Keep backups; check complex documents.
- No real-time co-editing (see above). No comments shared through CryptPad: comments
  and tracked changes live inside the office file.
- Documents created with OnlyOffice cannot be opened (a message says so).
- PdfCraft's OCR runs in a Web Worker, which gets CryptPad's standard CSP (no
  WebAssembly): OCR may be unavailable.
- A version is a full file: very large presentations use storage at each save.
  CryptPad's `maxUploadSize` limits the size of a document.

## License and credits

- This project: **AGPL-3.0-or-later**, like CryptPad. Copyright © 2026 Guyliano Buyssens.
- [CryptPad](https://github.com/cryptpad/cryptpad), XWiki SAS and contributors, AGPL-3.0.
- [WordCraft](https://github.com/storytold/wordcraft),
  [GridCraft](https://github.com/storytold/gridcraft),
  [DeckCraft](https://github.com/storytold/deckcraft),
  [PdfCraft](https://github.com/storytold/pdfcraft),
  [FilmCraft](https://github.com/storytold/filmcraft),
  [FigCraft](https://github.com/storytold/figcraft),
  [CADCraft](https://github.com/storytold/cadcraft): the ArtCraft team, MIT or
  Apache-2.0. They are downloaded at build time from their official releases, not
  redistributed here; their licenses and notices are kept next to each app.
- `tests/fixtures/`: example files from FigCraft and CADCraft (see `SOURCES.md`).

## Contributing

Bug reports, ideas and pull requests are welcome, in English or in French: read the
[contributing guidelines](CONTRIBUTING.md) (where to report what, branches, tests) and the
[code of conduct](CODE_OF_CONDUCT.md). Report security vulnerabilities privately, as the
[security policy](SECURITY.md) explains.

## Author

<p>
  <b>Guyliano Buyssens</b> · <a href="https://gbuyssens.pro">gbuyssens.pro</a> ·
  <a href="mailto:contact@gbuyssens.pro">contact@gbuyssens.pro</a>
</p>

Questions, bug reports and ideas are welcome in the
[issues](https://github.com/gbuyssens/cryptpad-craft/issues). Problems inside an editor
itself belong to the Craft app's own repository.
