# syntax=docker/dockerfile:1
# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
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
# Le cache BuildKit garde chaque app préparée : ajouter une app ne recompresse pas les autres.
RUN --mount=type=cache,target=/cache CRAFT_CACHE=/cache sh /build/fetch-craft.sh /build/versions.txt /out

FROM cryptpad/cryptpad:version-${CRYPTPAD_VERSION}
COPY --chown=cryptpad:cryptpad overlay/www/ /cryptpad/www/
COPY --chown=cryptpad:cryptpad --from=craft /out/ /cryptpad/www/common/onlyoffice/craft/
COPY craft/patch-cryptpad.sh craft/register-types.js craft/types.json /tmp/craft/
RUN sh /tmp/craft/patch-cryptpad.sh /cryptpad \
    && node /tmp/craft/register-types.js /cryptpad /tmp/craft/types.json
LABEL org.opencontainers.image.title="cryptpad-craft" \
      org.opencontainers.image.description="CryptPad with ArtCraft's Craft apps (WordCraft, GridCraft, DeckCraft, PdfCraft…) as editors" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"
