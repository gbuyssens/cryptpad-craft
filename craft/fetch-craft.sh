#!/bin/sh
# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Télécharge les builds web des apps Craft listés dans versions.txt, vérifie
# leur SHA-256, les prépare pour CryptPad et les dépose dans <sortie>/<app>/.
#
#   fetch-craft.sh versions.txt <sortie>
#
# Préparation :
#   - index.html : ?ver=<version> sur le glue JS et le .wasm, pour que CryptPad
#     les serve avec un cache d'un an (il ne le fait que pour les URL ?ver=) ;
#   - précompression gzip et brotli des .wasm et .js (connect-gzip-static de
#     CryptPad sert les .br/.gz voisins) : le .wasm de WordCraft passe de ~70 Mo
#     à ~15 Mo sur le réseau.
set -eu

LIST=$1
OUT=$2
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT"
: > "$OUT/VERSIONS"

grep -v '^[[:space:]]*#' "$LIST" | while read -r app version sha; do
    [ -n "${app:-}" ] || continue
    echo ">> $app $version"
    # Cache facultatif (CRAFT_CACHE) : une app déjà préparée pour cette version et
    # cette empreinte est reprise telle quelle (le brotli niveau 11 est long).
    cached="${CRAFT_CACHE:-}/$app-$version-$sha"
    if [ -n "${CRAFT_CACHE:-}" ] && [ -f "$cached/index.html" ]; then
        rm -rf "$OUT/$app"
        cp -a "$cached" "$OUT/$app"
        echo "$app $version" >> "$OUT/VERSIONS"
        echo "   (cache)"
        continue
    fi
    zip="$WORK/$app.zip"
    url="https://github.com/storytold/$app/releases/download/v$version/$app-web-$version.zip"
    curl -fsSL --retry 3 -o "$zip" "$url"
    echo "$sha  $zip" | sha256sum -c -

    mkdir -p "$WORK/$app"
    unzip -q "$zip" -d "$WORK/$app"
    src="$WORK/$app/$app-web-$version"
    [ -f "$src/index.html" ] || { echo "index.html absent de $app-web-$version.zip" >&2; exit 1; }

    dest="$OUT/$app"
    rm -rf "$dest"
    mkdir -p "$dest"
    cp -a "$src/." "$dest/"
    # Règles d'en-têtes pour d'autres hébergeurs : sans objet derrière CryptPad
    rm -f "$dest/_headers" "$dest/.htaccess"

    for f in "$dest"/*.js "$dest"/*_bg.wasm; do
        b=$(basename "$f")
        sed -i "s#\./$b\([\"']\)#./$b?ver=$version\1#g" "$dest/index.html"
    done
    # Au moins le glue JS doit être versionné (certaines apps, comme FilmCraft, laissent
    # le glue charger lui-même le .wasm : celui-là est alors revalidé à chaque ouverture)
    grep -q "?ver=$version" "$dest/index.html" || {
        echo "réécriture de $app/index.html impossible : le format du build a changé" >&2
        exit 1
    }

    find "$dest" -type f \( -name '*.wasm' -o -name '*.js' \) | while read -r f; do
        gzip -9 -k -f "$f"
        brotli -q 11 -k -f "$f"
    done

    if [ -n "${CRAFT_CACHE:-}" ]; then
        rm -rf "$cached"
        cp -a "$dest" "$cached"
    fi
    echo "$app $version" >> "$OUT/VERSIONS"
done

echo ">> prêt :"
cat "$OUT/VERSIONS"
du -sh "$OUT"/*/
