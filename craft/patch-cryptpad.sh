#!/bin/sh
# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Branche les apps Document, Tableur et Présentation de CryptPad sur l'intégration
# Craft. Seul le script d'amorçage des pages change ; tout le reste de CryptPad
# (Drive, partage, chiffrement, historique) est utilisé tel quel.
#
#   patch-cryptpad.sh /cryptpad
#
# Échoue si CryptPad a changé les lignes attendues : mieux vaut un build cassé
# qu'une instance qui chargerait OnlyOffice sans lui.
set -eu

ROOT=${1:-/cryptpad}

replace() { # fichier ancien nouveau
    grep -qF "$2" "$1" || { echo "motif introuvable dans $1 : $2" >&2; exit 1; }
    sed -i "s#$2#$3#" "$1"
    grep -qF "$3" "$1"
}

for t in doc sheet presentation; do
    replace "$ROOT/www/$t/index.html" \
        'data-bootload="/common/onlyoffice/main.js"' \
        'data-bootload="/common/craft/main.js"'
    replace "$ROOT/www/$t/inner.html" \
        'data-bootload="/common/onlyoffice/inner.js"' \
        'data-bootload="/common/craft/inner.js"'
done

# Le client n'active ces trois types que si le serveur annonce la version
# d'OnlyOffice attendue (src/common/onlyoffice/current-version.js) : on la
# relève pour la documentation et le contrôle au démarrage.
v=$(sed -n "s/.*const version = \([0-9][0-9]*\);.*/\1/p" "$ROOT/src/common/onlyoffice/current-version.js")
[ -n "$v" ] || { echo "version OnlyOffice attendue introuvable" >&2; exit 1; }
echo "v$v" > "$ROOT/www/common/craft/oo-version.txt"
echo "CryptPad attend onlyOffice.availableVersions = ['v$v'] dans config.js"
