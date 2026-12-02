# SPDX-FileCopyrightText: 2026 cryptpad-craft contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# CryptPad avec les apps Craft (WordCraft, GridCraft, DeckCraft) à la place
# d'OnlyOffice pour Document, Tableur et Présentation.
#
#   docker build -t cryptpad-craft:2026.10.0 .
#
# Puis, dans config/config.js de l'instance :
#   onlyOffice: { availableVersions: ['v9'] },
# (la valeur exacte est affichée pendant le build, voir README).

ARG CRYPTPAD_VERSION=2026.10.0

FROM debian:trixie-slim AS craft
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl unzip brotli \
    && rm -rf /var/lib/apt/lists/*
COPY craft/versions.txt craft/fetch-craft.sh /build/
RUN sh /build/fetch-craft.sh /build/versions.txt /out

FROM cryptpad/cryptpad:version-${CRYPTPAD_VERSION}
COPY --chown=cryptpad:cryptpad overlay/www/ /cryptpad/www/
COPY --chown=cryptpad:cryptpad --from=craft /out/ /cryptpad/www/common/onlyoffice/craft/
COPY craft/patch-cryptpad.sh /tmp/patch-cryptpad.sh
RUN sh /tmp/patch-cryptpad.sh /cryptpad
LABEL org.opencontainers.image.title="cryptpad-craft" \
      org.opencontainers.image.description="CryptPad with ArtCraft's WordCraft, GridCraft and DeckCraft as office editors" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"
