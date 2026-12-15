<p align="center">
  <img src="docs/images/banner.svg" alt="cryptpad-craft : la suite bureautique de CryptPad avec les apps Craft d'ArtCraft" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence : AGPL-3.0-or-later" src="https://img.shields.io/badge/licence-AGPL--3.0--or--later-6366f1"></a>
  <a href="https://github.com/cryptpad/cryptpad"><img alt="CryptPad 2026.10.2" src="https://img.shields.io/badge/CryptPad-2026.10.2-0d9488"></a>
  <a href="#les-apps"><img alt="7 apps Craft" src="https://img.shields.io/badge/apps%20Craft-7-a855f7"></a>
  <a href="#tests"><img alt="Tests e2e : 66 sur 66" src="https://img.shields.io/badge/tests%20e2e-66%2F66-16a34a"></a>
  <a href="#confidentialité"><img alt="Aucune télémétrie" src="https://img.shields.io/badge/t%C3%A9l%C3%A9m%C3%A9trie-aucune-334155"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>Français</b></p>

CryptPad fournit sa suite bureautique via OnlyOffice : lourd à installer, et
optionnel depuis 2024. Les apps Craft sont des éditeurs bureautiques open source,
écrits en Rust, qui tournent dans le navigateur en WebAssembly et lisent et écrivent
nativement le `.docx`, le `.xlsx` et le `.pptx`. **cryptpad-craft les intègre à
CryptPad** : les trois entrées bureautiques du Drive ouvrent un éditeur Craft, quatre
autres apps Craft deviennent de nouveaux types de documents, et tout le reste est
fourni par CryptPad : le Drive, le partage, les droits d'accès, les mots de passe,
l'historique, les modèles et le chiffrement de bout en bout.

<p align="center">
  <img src="docs/images/drive-new.png" alt="Le Drive de CryptPad et son menu Nouveau : Document, Tableur, Présentation, PDF, Montage vidéo, Design d'interface et DAO" width="100%">
</p>

## Les apps

| App CryptPad | Éditeur | Format enregistré |
|---|---|---|
| Document | [WordCraft](https://github.com/storytold/wordcraft) | `.docx` (aussi `.odt`, `.rtf`) |
| Tableur | [GridCraft](https://github.com/storytold/gridcraft) | `.xlsx` |
| Présentation | [DeckCraft](https://github.com/storytold/deckcraft) | `.pptx` (ou `.deckcraft`, le format natif de DeckCraft) |
| PDF *(nouveau type)* | [PdfCraft](https://github.com/storytold/pdfcraft) | `.pdf` |
| Montage vidéo *(nouveau type)* | [FilmCraft](https://github.com/storytold/filmcraft) | projet `.fcproj` + médias du Drive |
| Design d'interface *(nouveau type)* | [FigCraft](https://github.com/storytold/figcraft) | `.figcraft` |
| Dessin technique (DAO) *(nouveau type)* | [CADCraft](https://github.com/storytold/cadcraft) | `.dxf` (aussi `.dwg`) |

<table>
  <tr>
    <td width="50%"><img src="docs/images/document.png" alt="Un manuel ouvert dans WordCraft, dans CryptPad"><p align="center"><b>Document</b> · WordCraft</p></td>
    <td width="50%"><img src="docs/images/spreadsheet.png" alt="Un budget ouvert dans GridCraft, dans CryptPad"><p align="center"><b>Tableur</b> · GridCraft</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/presentation.png" alt="Une présentation ouverte dans DeckCraft, dans CryptPad"><p align="center"><b>Présentation</b> · DeckCraft</p></td>
    <td><img src="docs/images/pdf.png" alt="Une newsletter PDF ouverte dans PdfCraft, dans CryptPad"><p align="center"><b>PDF</b> · PdfCraft</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/video.png" alt="Un projet vidéo dans FilmCraft, avec des images et un son du Drive"><p align="center"><b>Montage vidéo</b> · FilmCraft, avec les médias du Drive</p></td>
    <td><img src="docs/images/design.png" alt="Une maquette d'interface ouverte dans FigCraft, dans CryptPad"><p align="center"><b>Design d'interface</b> · FigCraft</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/cad.png" alt="Un plan d'appartement ouvert dans CADCraft, dans CryptPad"><p align="center"><b>Dessin technique</b> · CADCraft</p></td>
    <td><img src="docs/images/open-in.png" alt="Clic droit sur un PDF du Drive : Ouvrir dans PDF"><p align="center"><b>Ouvrir dans …</b> depuis le Drive</p></td>
  </tr>
</table>

<sub>Captures prises avec l'interface en anglais.</sub>

## Fonctionnement

<p align="center">
  <img src="docs/images/architecture.svg" alt="Dans le navigateur, CryptPad héberge une iframe sandboxée où l'intégration dialogue avec une app Craft via son host bridge ; les fichiers enregistrés sont chiffrés dans le navigateur et stockés chiffrés sur le serveur" width="100%">
</p>

<sub>Schéma en anglais : le navigateur chiffre et déchiffre, le serveur ne voit que des données chiffrées.</sub>

- **Stockage chiffré de bout en bout.** Un pad ne contient qu'un petit JSON. Chaque
  enregistrement est un fichier bureautique complet, chiffré dans le navigateur et
  stocké comme blob *lié* au pad, exactement comme les checkpoints d'OnlyOffice. Les
  10 dernières versions sont conservées. Le serveur ne voit que des blobs chiffrés.
- **Même structure de données qu'OnlyOffice** (`content.hashes`) : les outils de
  CryptPad continuent de fonctionner (changement de mot de passe, purge de
  l'historique, suppression du pad et de ses fichiers, calcul du quota).
- **L'éditeur** tourne dans une iframe de même origine, dans la sandbox de CryptPad,
  via le host bridge des apps Craft (`?host=parent`) : l'app ouvre le fichier qu'on
  lui transmet et renvoie chaque fichier qu'elle enregistre.
- **Enregistrement.** Ctrl+S dans l'éditeur crée une version. Un document modifié est
  aussi enregistré automatiquement quelques secondes après la modification, et quand
  l'onglet passe en arrière-plan ; les autosaves rapprochées d'une même personne se
  remplacent, pour que l'historique garde des versions utiles. L'état affiché sous le
  titre est celui du fichier (*Modifications non enregistrées*, *Enregistrement…*,
  *Enregistré à …*), pas seulement celui du pad, et quitter la page avec des
  modifications non enregistrées demande confirmation et lance l'enregistrement. Les
  exports (PDF, PNG, CSV…) sont téléchargés, jamais enregistrés comme versions.
- **Travail à plusieurs : une personne modifie à la fois.** Les apps Craft n'ont pas de
  co-édition en temps réel : l'intégration laisse donc une personne modifier à la fois,
  et les autres suivent. La première personne qui modifie le document a la main, et
  chacun voit sous le titre qui modifie. Les autres suivent en direct (chaque
  enregistrement automatique leur arrive en quelques secondes, ouvert sur place sans
  recharger l'éditeur dans Document, Tableur, Présentation et DAO) et leur éditeur est
  verrouillé pendant ce temps ; *Demander la main* fait enregistrer les modifications en
  cours, puis la main passe. Elle se libère après une minute sans modification, ou quand
  la personne quitte le document. Ces informations passent par le canal chiffré des
  curseurs de CryptPad et n'entrent jamais dans le document. Si deux personnes modifient
  malgré tout au même instant, la première garde la main et l'autre est prévenue que ses
  modifications attendent son tour. La co-édition en temps réel reste l'objectif
  ([#6](https://github.com/gbuyssens/cryptpad-craft/issues/6)) : elle demande des sessions
  partagées dans les apps Craft, proposées pour passer par les canaux chiffrés de CryptPad.
- **Les liens en lecture seule** ouvrent le document sans possibilité d'enregistrer
  (WordCraft et DeckCraft démarrent en mode lecture).
- **Fonctions du Drive** : *Importer* (`.docx`, `.doc`, `.odt`, `.xlsx`, `.ods`,
  `.csv`, `.pptx`, `.ppt`…), *Exporter* et *Télécharger* renvoient le fichier
  enregistré ; les modèles fonctionnent. Un fichier déjà uploadé dans le Drive s'ouvre
  dans une app Craft par clic droit → *Ouvrir dans …* ou depuis le menu *Fichier* de
  l'aperçu : les fichiers de CryptPad sont immuables, on obtient donc une copie
  modifiable et l'original reste intact. Un PDF ouvert d'un double-clic s'affiche
  directement dans PdfCraft ; l'enregistrer crée une copie dans le Drive.

Seuls deux fichiers de CryptPad sont modifiés : le script de boot de
`www/{doc,sheet,presentation}/index.html` et de `inner.html` pointe vers
l'intégration. Le boot « outer » est celui des apps génériques de CryptPad, plus un
attribut de pad, `linked` : sans lui, le worker de CryptPad relit ces trois types de pads
quand il les range dans le Drive (il y cherche un canal OnlyOffice) et ferme au passage le
canal temps réel de l'éditeur, si bien que rien ne serait jamais enregistré. Le build échoue
si ces lignes changent en amont, plutôt que de produire une instance qui chargerait
OnlyOffice sans prévenir.

## Montage vidéo avec les médias du Drive

Un document *Montage vidéo* est un projet FilmCraft (`.fcproj`, versionné comme les autres
documents) accompagné d'une liste de **références vers des fichiers de votre Drive** : les
médias ne sont jamais copiés.

- **Fichier › Ajouter des médias depuis le Drive** ouvre le sélecteur de fichiers de
  CryptPad (vidéo, audio, images).
- À l'ouverture du projet, ses médias sont déchiffrés dans le navigateur et transmis à
  FilmCraft sous un nom stable *avant* le projet : aucun n'apparaît hors ligne.
- **Les exports vont dans votre Drive** (vidéos, images, sons), pas dans les téléchargements.
- Clic droit sur une vidéo, un son ou une image du Drive → *Ouvrir dans Montage vidéo* crée un
  projet qui la contient déjà.
- Limites du build web 0.21 de FilmCraft : **pas d'export MP4** (son encodeur H.264 a besoin
  d'un pool de threads que le navigateur ne fournit pas ; pas d'encodeur H.265) : exportez la
  vidéo en QuickTime (ProRes, MJPEG, DNxHR) ou en GIF, l'audio en WAV, MP3 ou AAC. Un fichier
  est limité à 512 Mo. Un fichier supprimé du Drive apparaît comme manquant dans le projet.

## Confidentialité

Tout l'intérêt de CryptPad, c'est que le serveur ne voit jamais vos documents. Cette
intégration le garantit toujours :

- les fichiers sont chiffrés et déchiffrés dans le navigateur ; le serveur ne stocke que
  des blobs chiffrés ;
- les apps Craft tournent entièrement dans le navigateur et ne font **aucune requête
  réseau** d'elles-mêmes (ni télémétrie, ni vérification de mises à jour). Et même si
  elles essayaient, la CSP « office » de CryptPad n'autorise que les deux origines de
  l'instance ;
- les liens présents dans les apps (Discord, À propos…) ne s'ouvrent que si on clique
  dessus.

CryptPad lui-même contacte `accounts.cryptpad.fr` à chaque démarrage, sauf si
`blockDailyCheck: true` est défini dans `config.js` : l'option équivalente du panneau
d'admin ne s'applique qu'une fois les decrees (réglages d'admin) chargés, donc après ce
premier appel.

## Ajouter une app Craft

Chaque app est décrite dans `craft/types.json` ; `craft/register-types.js` en fait un type
de document CryptPad au moment du build (pages, entrée du menu *Nouveau*, icône, libellés,
droits, gestion façon OnlyOffice du changement de mot de passe et des modèles).

```json
{
  "type": "pdfcraft",          "craft": "pdfcraft",      "appLabel": "PdfCraft",
  "label": { "en": "PDF", "fr": "PDF" },                 "icon": "file-type",
  "ext": "pdf", "stored": ["pdf"], "imports": ["pdf"],
  "firstVersion": "import",    "control": true,          "saveCmd": null
}
```

- `firstVersion` : comment un nouveau document obtient sa version 1 : `saveAs` (l'app
  accepte un nom de fichier), `saveBytes` (l'app renvoie ses octets) ou `import`
  (l'utilisateur ouvre un fichier du Drive ou en importe un) ;
- `control` : l'app n'expose `window.<app>` qu'avec `?control` ;
- `saveCmd` : commande utilisée pour l'autosave (`null` : Ctrl+S uniquement) ;
- `readView` : commande lancée pour les liens en lecture seule ; `icon` : une icône
  Lucide fournie avec CryptPad ;
- `mediaImport` : l'app assemble des médias (FilmCraft) : les fichiers acceptés autres que le
  document sont ajoutés au projet, et les exports sont stockés dans le Drive ;
- `notice` : une clé de `i18n.js`, affichée une fois dans un bandeau d'information ;
- `hostParams` : paramètres ajoutés à l'URL de l'app (FigCraft : `save=managed`, pour des
  enregistrements confirmés) ;
- `saveAsCmd` : la commande « Enregistrer sous » de l'app, `$name` étant le nom du fichier
  (`file.saveAs` par défaut) ;
- `afterOpen` : commande lancée après l'ouverture d'un fichier, dont le résultat est ignoré
  (CADCraft nomme le dessin avec `saveas` pour que son `qsave` fonctionne) ;
- `busyCheck` : commande dont la réponse numérique, si elle est positive, repousse
  l'autosave (CADCraft : `getvar CMDACTIVE`, pour ne pas interrompre un tracé en cours) ;
- `replaceOpen` : comment l'app ouvre une nouvelle version à la place de l'actuelle, pour
  suivre les modifications de quelqu'un sans recharger. Soit une liste des documents et une
  commande de fermeture (`{"list": [cmd, params], "items": clé ou null, "key": "id", "close":
  [cmd, {"id": "$id"}]}` : WordCraft, GridCraft), soit les commandes qui ferment l'ancien
  document une fois le nouveau affiché (`{"after": [[cmd, params], …]}` : DeckCraft,
  CADCraft). Sans ce champ, ou si une étape échoue, l'éditeur est rechargé. Demande en amont
  d'un moyen générique : [storytold/craft-libs#4851](https://github.com/storytold/craft-libs/issues/4851).

`firstVersion` peut aussi valoir `app` : l'utilisateur crée le fichier dans l'app (ou en ouvre
un depuis le Drive) et son premier enregistrement devient la version 1 (cas de FigCraft, qui
n'a pas d'API de scripting dans le navigateur).

Non intégrées : **LightCraft**, dont la version web expérimentale stocke sa photothèque en
clair dans le stockage local du navigateur et ne documente pas de host bridge ; **PhotoCraft,
VectorCraft, SoundCraft, DesignCraft, EffectCraft, TextureCraft**, qui n'ont pas encore de
host bridge.

Ajoutez ensuite le build web de l'app dans `craft/versions.txt`. Seules les apps qui
implémentent le host bridge Craft (`?host=parent`) peuvent être ajoutées de cette façon.

## Installation

Prérequis : une instance CryptPad lancée avec Docker (image officielle), et des
navigateurs compatibles WebGL2 ou WebGPU.

1. Builder l'image (le build télécharge les builds web des apps Craft depuis leurs
   releases GitHub et vérifie leur SHA-256) :

   ```sh
   git clone https://github.com/gbuyssens/cryptpad-craft
   cd cryptpad-craft
   docker build --build-arg CRYPTPAD_VERSION=2026.10.2 -t cryptpad-craft:2026.10.2 .
   ```

   Le build affiche la version d'OnlyOffice attendue par CryptPad, par exemple
   `CryptPad attend onlyOffice.availableVersions = ['v9']`.

2. Dans le `config/config.js` de l'instance, ajouter :

   ```js
   onlyOffice: { availableVersions: ['v9'] },
   ```

   CryptPad n'affiche Document, Tableur et Présentation que si le serveur annonce
   cette version. Rien d'OnlyOffice n'est installé ni chargé.

3. Remplacer `cryptpad/cryptpad:version-2026.10.2` par `cryptpad-craft:2026.10.2`
   dans le `docker-compose.yml`, puis redémarrer.

Si vous construisez votre propre image par-dessus (avec un plugin SSO, par exemple),
partez de `FROM cryptpad-craft:<version>`.

### Derrière un reverse proxy

Rien à configurer. Les apps Craft sont servies par CryptPad sous
`/common/onlyoffice/craft/`, un chemin qui reçoit déjà la CSP « office » de CryptPad
(`unsafe-eval` est nécessaire pour compiler le WebAssembly). Les `.wasm` sont
précompressés (Brotli et gzip) : laissez passer l'en-tête `Accept-Encoding` et ne
recompressez pas les réponses qui ont déjà un `Content-Encoding`. Le `.wasm` de
WordCraft pèse environ 70 Mo (15 Mo compressé), puis il est mis en cache par le
navigateur.

## Mise à jour

- **Apps Craft** : modifier `craft/versions.txt` (version et SHA-256 de
  `<app>-web-<version>.zip`, publié dans le `SHA256SUMS.txt` de chaque release),
  puis rebuilder.
- **CryptPad** : rebuilder avec le nouveau `CRYPTPAD_VERSION`, lancer les tests et
  vérifier la valeur affichée pour `onlyOffice.availableVersions`.

## Tests

`tests/e2e/lancer.sh <image>` démarre une instance CryptPad jetable sans accès réseau,
crée un compte de test et vérifie dans Chromium headless :

- Document, Tableur et Présentation : création de la version 1, saisie et
  enregistrement, rechargement (le fichier rechargé contient le texte), second onglet
  qui suit une nouvelle version, bandeau de conflit, lien en lecture seule et export
  depuis le Drive ;
- PDF : nouveau document à partir d'un fichier du Drive, et ancien PDF du Drive ouvert
  dans PdfCraft ;
- « Ouvrir dans … » depuis le Drive ;
- Montage vidéo : médias ajoutés depuis le Drive, réouverture sans doublon ni média
  manquant, export stocké dans le Drive ;
- Design d'interface et DAO : première version, enregistrement, rechargement.

Les captures d'écran et un rapport JSON sont écrits dans `tests/e2e/sortie/`.

`SCRIPT=captures.py tests/e2e/lancer.sh <image>` régénère les captures de ce README
(interface en anglais, contenu de démonstration) dans la même instance jetable.

`tests/sonde/` contient une page hôte minimale et les scripts d'exploration qui ont servi
à étudier le host bridge de chaque app Craft hors de CryptPad : c'est le point de départ
pour ajouter une app.

## Limites

- Les apps Craft sont en **alpha**. Gardez des sauvegardes et vérifiez les documents
  complexes.
- Pas de co-édition en temps réel (voir plus haut). Pas de commentaires partagés via
  CryptPad : les commentaires et le suivi des modifications sont stockés dans le
  fichier bureautique lui-même.
- Les documents créés avec OnlyOffice ne peuvent pas être ouverts (un message l'indique).
- L'OCR de PdfCraft tourne dans un Web Worker, qui reçoit la CSP standard de CryptPad
  (sans WebAssembly) : l'OCR peut donc être indisponible.
- Une version est un fichier complet : une très grosse présentation consomme du
  stockage à chaque enregistrement. Le `maxUploadSize` de CryptPad limite la taille
  d'un document.

## Licence et crédits

- Ce projet : **AGPL-3.0-or-later**, comme CryptPad. Copyright © 2026 Guyliano Buyssens.
- [CryptPad](https://github.com/cryptpad/cryptpad), XWiki SAS et contributeurs, AGPL-3.0.
- [WordCraft](https://github.com/storytold/wordcraft),
  [GridCraft](https://github.com/storytold/gridcraft),
  [DeckCraft](https://github.com/storytold/deckcraft),
  [PdfCraft](https://github.com/storytold/pdfcraft),
  [FilmCraft](https://github.com/storytold/filmcraft),
  [FigCraft](https://github.com/storytold/figcraft),
  [CADCraft](https://github.com/storytold/cadcraft) : l'équipe ArtCraft, sous licence
  MIT ou Apache-2.0. Ils sont téléchargés au build depuis leurs releases officielles, et
  ne sont pas redistribués ici ; leurs fichiers LICENSE et NOTICE sont conservés à côté
  de chaque app.
- `tests/fixtures/` : fichiers d'exemple de FigCraft et CADCraft (voir `SOURCES.md`).

## Contribuer

Signalements, idées et pull requests sont les bienvenus, en français ou en anglais : lisez
le [guide de contribution](CONTRIBUTING.md) (où signaler quoi, branches, tests) et le
[code de conduite](CODE_OF_CONDUCT.md). Les failles de sécurité se signalent en privé,
comme l'explique la [politique de sécurité](SECURITY.md).

## Auteur

<p>
  <b>Guyliano Buyssens</b> · <a href="https://gbuyssens.pro">gbuyssens.pro</a> ·
  <a href="mailto:contact@gbuyssens.pro">contact@gbuyssens.pro</a>
</p>

Questions, bugs et idées : ouvrez une
[issue](https://github.com/gbuyssens/cryptpad-craft/issues). Un problème dans l'éditeur
lui-même relève du dépôt de l'app Craft concernée.
