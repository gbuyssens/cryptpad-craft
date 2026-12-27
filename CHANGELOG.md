# Changelog

## 0.8.0 — 2026-12-27

- Craft apps updated: WordCraft 0.22.0, DeckCraft 0.21.0, FigCraft 0.21.0, CADCraft 0.22.1
  (GridCraft 0.20.0, PdfCraft 0.23.2 and FilmCraft 0.21.1 unchanged). The in-place open of
  Document, Presentation and CAD drawing was measured again on the new builds: same commands,
  no stray `dirty` or `save` message.
- Tests: whole suite 67/67. Tried on a production instance before release.

## 0.7.0 — 2026-12-15

- **Following without reloading** ([#11](https://github.com/gbuyssens/cryptpad-craft/issues/11)):
  a new version saved by the person editing opens in place in the follower's editor, without
  restarting the app, in Document, Spreadsheet, Presentation and CAD drawing (the app opens it
  as a second document, then the previous one is closed with the app's own command); other
  apps, and any failed step, fall back to the reload. Following can therefore keep up every
  3 seconds instead of 8.
- `types.json`: `replaceOpen`. Upstream request for a generic replace:
  [storytold/craft-libs#4851](https://github.com/storytold/craft-libs/issues/4851).
- Tests: a follower step checks the new version opens in place without reloading the editor.
  Whole suite: 67/67. Tried on a production instance before release.

## 0.6.0 — 2026-12-14

- **Presence** ([#2](https://github.com/gbuyssens/cryptpad-craft/issues/2)): under the title,
  who is editing the document right now, shared on CryptPad's encrypted cursor channel.
- **One editor at a time** ([#3](https://github.com/gbuyssens/cryptpad-craft/issues/3)): the
  first person who changes the document holds the pen; the others follow live with their
  editor locked, and can ask to edit (the holder's changes are saved, then the pen passes).
  The pen is released after a minute without changes or when its holder leaves; when two
  people start at the same moment, the earlier one keeps it. Autosave never overwrites the
  holder's work, nor a newer version the user has not seen yet.
- Real-time co-editing remains the goal ([#6](https://github.com/gbuyssens/cryptpad-craft/issues/6)):
  proposed upstream as a session carried over the host bridge, with CryptPad's encrypted
  channels as the relay (storytold/craft-libs#3235).
- Following live reloads the editor at most every 8 seconds and never over a load in
  progress, so that it keeps up with an editor who saves every few seconds.
- Community health files: code of conduct (Contributor Covenant 2.1), contributing
  guidelines, security policy with private vulnerability reporting, issue templates (bug
  report, feature request, routing to the Craft apps and to CryptPad) and pull request
  template ([#5](https://github.com/gbuyssens/cryptpad-craft/issues/5)).
- Ask to edit now always hands the pen over ([#7](https://github.com/gbuyssens/cryptpad-craft/issues/7)):
  the holder is locked as soon as someone asks, their changes are saved, and the pen stays
  reserved for the person who asked (everyone else sees "passing to …") while their editor
  loads the latest version, for at most a minute.
- The chat and the user list open beside the editor again, as in CryptPad's other apps,
  instead of under it ([#8](https://github.com/gbuyssens/cryptpad-craft/issues/8)).
- The *Ask to edit* button and the banners' buttons stay readable with CryptPad's dark
  theme ([#9](https://github.com/gbuyssens/cryptpad-craft/issues/9)).

## 0.5.0 — 2026-12-14

- CryptPad **2026.10.2** (security fixes of 2026.10.1 and 2026.10.2; was 2026.10.0).
- WordCraft **0.21.0** (was 0.19.1): bundled Inter as default font, so new documents no longer
  ask for the missing Aptos font; automation commands refuse unknown parameters.
- FigCraft **0.20.0** (was 0.19.0), FilmCraft **0.21.1** (was 0.21.0).
- **Saved means saved.** The state under the title is now the file's own: *Unsaved changes*
  as soon as the app has changes, *Saving…*, then *Saved at …* only once the new version is
  on the server. CryptPad's own indicator only reflected the pad's sync and said *Saved*
  while the drawing or text was not: CAD lines were lost when leaving without Ctrl+S
  ([#1](https://github.com/gbuyssens/cryptpad-craft/issues/1)).
- Autosave a few seconds after a change (was one minute); close automatic saves by the
  same person replace each other in the history (10 minutes window).
- Leaving the page with unsaved changes asks for confirmation (`beforeunload`, set from
  the outer page) and starts the save at once.
- `busyCheck` in `types.json`: CADCraft's autosave waits for the end of a drawing command
  (`getvar CMDACTIVE`) instead of interrupting it.
- Tests: a real typing scenario without Ctrl+S (state, leave confirmation, autosave, text
  back after reload) and a CAD line drawn without Ctrl+S.

## 0.4.2 — 2026-12-14

First public release.

- README (English and French): banner, screenshots of the seven apps taken in CryptPad,
  architecture diagram, badges, author section.
- `tests/e2e/captures.py` regenerates the screenshots in the throw-away test instance
  (`SCRIPT=captures.py tests/e2e/lancer.sh <image>`).
- `tests/sonde/`: exploratory duplicates removed, one probe kept per app family.
- Every source file carries its SPDX licence and copyright header.
- No change to the integration code.

## 0.4.1 — 2026-12-02

- File viewer: a file of a `viewer` format (PDF) opens directly in its Craft app; saving creates
  a copy in the Drive, *Create a document* turns it into a versioned document.
- Video editing: visible *Add media from the Drive* button, banner on an empty project, media
  that reach FilmCraft another way (drag and drop) are copied to the Drive on save, readable
  media names (`name-<id>.ext`).
- Media references and versions are reported saved only once the server has them; an explicit
  "document open" state guards every call to the app; typed banners.
- End-to-end test: 49/49.

## 0.4.0 — 2026-12-02

- New types: **Interface design** (FigCraft 0.19.0, confirmed saves with `save=managed`) and
  **CAD drawing** (CADCraft 0.21.0, DXF/DWG).
- `types.json`: `hostParams`, `saveAsCmd`, `afterOpen`, and `firstVersion: "app"`.
- LightCraft deliberately left out (unencrypted local photo library, no documented host bridge).
- After a file is sent, the integration waits until the app really has a document open
  (`docInspect`); `afterOpen` is retried while the app is still reading the file.
- End-to-end test: 45/45 (eight scenarios).

## 0.3.0 — 2026-12-02

- New type: **Video editing**, edited with FilmCraft 0.21.0. The project is versioned like
  the other documents; its media are references to files in the Drive, decrypted in the
  browser and handed to FilmCraft before the project so that nothing is offline.
- *Add media from the Drive*, exports stored in the Drive, *Open in Video editing* from a
  video, sound or image of the Drive.
- Known limit of FilmCraft's web build: no MP4/H.264 export (thread pool unavailable in the
  browser); QuickTime, GIF and audio exports work. An information banner says so.
- End-to-end test: 38/38.

## 0.2.1 — 2026-12-02

- "Open in …" for files already uploaded to the Drive: one right-click entry per Craft app,
  shown according to the formats it accepts, and the same entries in the file viewer's File
  menu (also for Document, Spreadsheet and Presentation). The new document takes the file as
  its first version; the original file is untouched.
- End-to-end test: 32/32 (including upload → right-click → new document).

## 0.2.0 — 2026-12-02

- Any Craft app with the host bridge can become a CryptPad document type: describe it in
  `craft/types.json`; `craft/register-types.js` declares it at build time (pages, *New* menu,
  icon, labels, registered users only, OnlyOffice-like handling for passwords and templates).
- New type: **PDF**, edited with PdfCraft 0.23.2.
- "Choose from the Drive": a Drive file, decrypted in the browser, becomes the document.
- Confirmed saves (`<app>:saved`) for apps that number their saves.
- "Saved" only once the server has acknowledged the new version.
- Per-app BuildKit cache: adding an app does not recompress the others.
- Privacy section in the README (no telemetry; CryptPad's `blockDailyCheck`).
- End-to-end test: 28/28.

## 0.1.0 — 2026-12-02

First release.

- Document, Spreadsheet and Presentation open WordCraft 0.19.1, GridCraft 0.20.0 and
  DeckCraft 0.20.0 instead of OnlyOffice (CryptPad 2026.10.0).
- Storage compatible with CryptPad's OnlyOffice layout (`content.hashes`, encrypted blobs
  linked to the pad, last 10 versions).
- Autosave, version follow-up between tabs, conflict banner, read-only links, Drive import,
  export and download, templates, "open with" from an uploaded file.
- End-to-end test against a throw-away CryptPad: 22/22.
