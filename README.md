# cryptpad-craft

**CryptPad's Document, Spreadsheet and Presentation apps, powered by ArtCraft's
[WordCraft](https://github.com/storytold/wordcraft),
[GridCraft](https://github.com/storytold/gridcraft) and
[DeckCraft](https://github.com/storytold/deckcraft) instead of OnlyOffice.**

*[Version française](README.fr.md)*

CryptPad ships its office suite through OnlyOffice, which is heavy to install and
optional since 2024. The Craft apps are open-source office editors written in Rust
that run in the browser through WebAssembly and read and write `.docx`, `.xlsx` and
`.pptx` natively. This project plugs them into CryptPad so that the three office
entries of the Drive open a Craft editor, while everything else stays CryptPad's:
the Drive, sharing, access rights, passwords, history, templates and end-to-end
encryption.

| CryptPad app | Editor | Stored as |
|---|---|---|
| Document | WordCraft | `.docx` (also `.odt`, `.rtf`) |
| Spreadsheet | GridCraft | `.xlsx` |
| Presentation | DeckCraft | `.pptx` (or DeckCraft's own `.deckcraft`) |
| PDF *(new type)* | PdfCraft | `.pdf` |
| Video editing *(new type)* | FilmCraft | `.fcproj` project + media from the Drive |
| Interface design *(new type)* | FigCraft | `.figcraft` |
| CAD drawing *(new type)* | CADCraft | `.dxf` (also `.dwg`) |

## How it works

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
- **Saving.** Ctrl+S in the editor creates a version. An unsaved document is saved
  automatically after one minute and when the tab goes to the background. Exports
  (PDF, PNG, CSV…) are downloaded, never stored as versions.
- **Several people at once.** CryptPad shows who is in the document. When someone
  saves, the others get the new version immediately, or, if they have unsaved
  changes, a banner instead of losing their work. **There is no real-time
  co-editing**: the Craft apps do not have it. The latest save wins; the previous
  version stays in the history.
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
  the drawing with `saveas` so that its quick save works).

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
   git clone https://github.com/<you>/cryptpad-craft
   cd cryptpad-craft
   docker build --build-arg CRYPTPAD_VERSION=2026.10.0 -t cryptpad-craft:2026.10.0 .
   ```

   The build prints the OnlyOffice version CryptPad expects, e.g.
   `CryptPad attend onlyOffice.availableVersions = ['v9']`.

2. In your instance's `config/config.js`, add:

   ```js
   onlyOffice: { availableVersions: ['v9'] },
   ```

   CryptPad only shows Document, Spreadsheet and Presentation when the server
   announces this version. Nothing from OnlyOffice is installed or loaded.

3. Use `cryptpad-craft:2026.10.0` instead of `cryptpad/cryptpad:version-2026.10.0`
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
registers a test account and, for each of the three apps, checks in headless
Chromium: creation of version 1, typing and saving, reload (the reloaded file
contains the text), a second tab following a new version, the conflict banner, a
read-only link, and the Drive export. Screenshots and a JSON report land in
`tests/e2e/sortie/`.

`tests/sonde/` is a minimal host page used to observe the Craft host bridge outside
CryptPad.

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

- This project: **AGPL-3.0-or-later**, like CryptPad.
- [CryptPad](https://github.com/cryptpad/cryptpad), XWiki SAS and contributors, AGPL-3.0.
- [WordCraft](https://github.com/storytold/wordcraft),
  [GridCraft](https://github.com/storytold/gridcraft),
  [DeckCraft](https://github.com/storytold/deckcraft): the ArtCraft team, MIT or
  Apache-2.0. They are downloaded at build time from their official releases, not
  redistributed here; their licenses and notices are kept next to each app.
