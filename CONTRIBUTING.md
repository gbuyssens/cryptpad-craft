# Contributing to cryptpad-craft

Thank you for your interest. Bug reports, ideas and pull requests are welcome, in English
or in French.

By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Where to report what

This repository only holds the integration of the Craft apps into CryptPad. Before opening
an issue, check where the problem belongs:

| The problem is… | Report it to |
|---|---|
| in the way a Craft app is plugged into CryptPad: saving, versions, history, status, sharing, the Drive, presence and turn-taking, the build or
the install | **this repository** |
| inside an editor itself: a formatting bug in WordCraft, a missing feature in GridCraft, a crash of CADCraft… | the app's own repository under [storytold](https://github.com/storytold) |
| in CryptPad, and it also happens without this integration | [cryptpad/cryptpad](https://github.com/cryptpad/cryptpad/issues) |
| a security vulnerability | privately, see the [security policy](SECURITY.md), **never in a public issue** |

When you are unsure, open the issue here: we will move it where it belongs.

## How we work

- **One issue per change.** A bug or a feature starts as an issue; the pull request that
  solves it says `Fixes #N`, so the issue closes when the change reaches `main`.
- **Branches.** `dev` receives the work in progress; `main` only moves with a release, once
  the change has been tried on a real instance. Open your pull requests against `dev`.
- **Small, focused pull requests.** One issue, one pull request. A refactoring with no change
  of behaviour goes in its own pull request.

## Development setup

You need Docker (with BuildKit) and a CryptPad version supported by the integration (see
the `CRYPTPAD_VERSION` default in the `Dockerfile`).

```sh
git clone https://github.com/gbuyssens/cryptpad-craft
cd cryptpad-craft
git switch dev
docker build -t cryptpad-craft:dev .
```

The first build downloads and compresses the Craft web builds (several minutes); later
builds reuse the cache.

### Tests

`tests/e2e/lancer.sh <image>` starts a throw-away CryptPad without network access and drives
it with headless Chromium: every document type, autosave, the leave confirmation,
turn-taking between two accounts, the Drive. Run the whole suite before opening
a pull request, and give its result (`N/N étapes réussies`) in the description.

```sh
tests/e2e/lancer.sh cryptpad-craft:dev                 # everything
tests/e2e/lancer.sh cryptpad-craft:dev doc,autosave    # some scenarios only
```

A change of behaviour comes with a test step that fails without it. Screenshots and a JSON
report land in `tests/e2e/sortie/`.

`SCRIPT=captures.py tests/e2e/lancer.sh <image>` regenerates the screenshots of the README.

## Rules of the code

- **Privacy first.** The point of CryptPad is that the server never sees the documents. Files
  are encrypted and decrypted in the browser only; the integration makes no network request
  other than to the instance's own origins, and adds no telemetry, tracking or third-party
  resource.
- **CryptPad stays CryptPad.** Change as little of CryptPad as possible: the integration lives
  in `overlay/www/common/craft/`, and the build scripts (`craft/patch-cryptpad.sh`,
  `craft/register-types.js`) must fail loudly if the code they patch changes upstream.
- **Same data layout as OnlyOffice** (`content.hashes`), so that CryptPad's own tools
  (password change, history trimming, deletion, storage accounting) keep working.
- **No build step for the client code**: plain JavaScript modules loaded by CryptPad's
  RequireJS, in the style of the surrounding code.
- **Interface text** goes through `overlay/www/common/craft/i18n.js`, in English and French.
- **Adding a Craft app**: see *Adding a Craft app* in the README; only apps that implement the
  Craft host bridge (`?host=parent`) can be integrated this way.

## Commits

- A short first line saying what changes for the user, then, if needed, a body explaining why.
- Reference the issue (`Fixes #N` or `Part of #N`).
- Do not commit secrets, instance URLs or personal data, including in test fixtures and
  screenshots.

## Licence

cryptpad-craft is released under the **AGPL-3.0-or-later**, like CryptPad. By contributing,
you agree that your contribution is released under the same licence. New source files start
with an SPDX header:

```js
// SPDX-FileCopyrightText: 2026 Your Name <you@example.org>
//
// SPDX-License-Identifier: AGPL-3.0-or-later
```

## Contact

Guyliano Buyssens · [contact@gbuyssens.pro](mailto:contact@gbuyssens.pro)
