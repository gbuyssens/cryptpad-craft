#!/bin/sh
# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Lance le test de bout en bout contre une instance CryptPad jetable.
#
#   tests/e2e/lancer.sh <image cryptpad-craft> [types]
#   SCRIPT=captures.py tests/e2e/lancer.sh <image>   (captures du README)
#
# - l'instance tourne sans réseau sortant, sur localhost:3000/3001 de son
#   propre espace réseau, avec la configuration de tests/e2e/config ;
# - le navigateur (Playwright, Chromium + SwiftShader) partage cet espace
#   réseau : localhost est un contexte sécurisé, pas besoin de HTTPS ;
# - tout est supprimé à la fin ; captures et rapport dans tests/e2e/sortie/.
set -eu

IMAGE=$1
TYPES=${2:-doc,sheet,presentation,autosave,collab,pdfcraft,ouvrir,filmcraft,figcraft,cadcraft}
DIR=$(cd "$(dirname "$0")" && pwd)
PW_IMAGE=cryptpad-craft-e2e-runner:1
docker image inspect "$PW_IMAGE" >/dev/null 2>&1 || docker build -q -t "$PW_IMAGE" "$DIR" >/dev/null
NAME=cryptpad-craft-e2e-$$
OUT="$DIR/sortie"
rm -rf "$OUT"; mkdir -p "$OUT"; chmod 777 "$OUT"

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run -d --name "$NAME" --network none \
    --tmpfs /cryptpad/data:uid=4001,gid=4001 \
    --tmpfs /cryptpad/datastore:uid=4001,gid=4001 \
    --tmpfs /cryptpad/blob:uid=4001,gid=4001 \
    --tmpfs /cryptpad/block:uid=4001,gid=4001 \
    -v "$DIR/config/config.js:/cryptpad/config/config.js:ro" \
    -v "$DIR/config/infra.js:/cryptpad/config/infra.js:ro" \
    "$IMAGE" >/dev/null

# Le réseau « none » ne laisse que la boucle locale : parfait pour l'instance,
# et le navigateur s'y greffe avec --network container:<nom>.
i=0
until docker exec "$NAME" sh -c 'curl -fsS -o /dev/null http://127.0.0.1:3000/api/config' 2>/dev/null; do
    i=$((i + 1))
    [ $i -lt 120 ] || { docker logs --tail 50 "$NAME"; echo "CryptPad ne démarre pas" >&2; exit 1; }
    sleep 2
done
docker exec "$NAME" sh -c 'curl -fsS http://127.0.0.1:3000/api/config' | grep -o '"onlyOffice":[^}]*}' || true

docker run --rm --network "container:$NAME" --ipc=host \
    -v "$DIR:/e2e:ro" -v "$DIR/../fixtures:/fixtures:ro" -v "$OUT:/sortie" \
    "$PW_IMAGE" python3 "/e2e/${SCRIPT:-e2e.py}" http://localhost:3000 /sortie "$TYPES" "${DELAI:-240}"
docker logs "$NAME" > "$OUT/cryptpad.log" 2>&1 || true
