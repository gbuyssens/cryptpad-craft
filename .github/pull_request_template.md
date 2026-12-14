<!-- Open the pull request against `dev`. Delete the lines that do not apply. -->

Fixes #<!-- the issue this solves; "Part of #N" if it solves only part of it -->

**What the user saw:**

**Cause:**

**What changed:** <!-- the files touched and why the change is this wide and no wider -->

**Tests:** <!-- the e2e steps added or changed, and the result of the whole suite: N/N étapes réussies -->

**Checklist**

- [ ] The pull request targets `dev`.
- [ ] The whole end-to-end suite passes (`tests/e2e/lancer.sh <image>`).
- [ ] No network request to anything other than the instance, no telemetry, documents stay encrypted in the browser.
- [ ] New files carry an SPDX header (AGPL-3.0-or-later).
- [ ] Interface text is in `i18n.js`, in English and French.
- [ ] README (English and French) and CHANGELOG are up to date when the behaviour changes.
