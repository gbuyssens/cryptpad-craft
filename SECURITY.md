# Security policy

cryptpad-craft plugs editors into CryptPad, whose whole promise is that the server never
sees your documents. A flaw that weakens that promise is taken seriously.

## Supported versions

| Version | Supported |
|---|---|
| latest release (`main`) | yes |
| `dev` branch | yes, best effort |
| older releases | no: please upgrade |

The integration follows CryptPad's releases: run the CryptPad version set by the
`CRYPTPAD_VERSION` default of the `Dockerfile`, or a newer patch release.

## Reporting a vulnerability

**Do not open a public issue.** Report privately, by either:

- GitHub's private vulnerability reporting: *Security* tab → *Report a vulnerability*
  ([direct link](https://github.com/gbuyssens/cryptpad-craft/security/advisories/new));
- e-mail to [contact@gbuyssens.pro](mailto:contact@gbuyssens.pro), with "cryptpad-craft
  security" in the subject.

Please include the affected version, the steps or a proof of concept, and the impact you
see. You will get an acknowledgement within 7 days and an assessment as soon as it is
reproduced. Fixes are released as a new version, with an advisory crediting you unless you
prefer otherwise.

## Scope

In scope, for example:

- a document, a version or a media file reaching the server, a log or a third party in
  clear, or with keys that would let the server read it;
- a way for a Craft app, a crafted file or a crafted file name to run code outside the
  sandboxed editor frame, or to bypass CryptPad's content security policy;
- a read-only link that allows saving, or a user without access who can read or overwrite
  versions;
- a weakness in the build: an unverified download, a checksum that is not enforced.

Out of scope here, but welcome where they belong:

- vulnerabilities in **CryptPad** itself: follow
  [CryptPad's security policy](https://github.com/cryptpad/cryptpad/blob/main/SECURITY.md);
- vulnerabilities inside a **Craft app** (file parsing, rendering…): follow the policy of the
  app's repository under [storytold](https://github.com/storytold), for example
  [WordCraft's](https://github.com/storytold/wordcraft/blob/main/SECURITY.md).

If you are unsure, report here: we will forward it with your agreement.
