<p align="center">
  <img src="docs/images/banner.svg" alt="cryptpad-craft : la suite bureautique de CryptPad propulsée par les apps Craft d'ArtCraft" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence : AGPL-3.0-or-later" src="https://img.shields.io/badge/licence-AGPL--3.0--or--later-6366f1"></a>
  <a href="https://github.com/cryptpad/cryptpad"><img alt="CryptPad 2026.10.0" src="https://img.shields.io/badge/CryptPad-2026.10.0-0d9488"></a>
  <a href="#les-apps"><img alt="7 apps Craft" src="https://img.shields.io/badge/apps%20Craft-7-a855f7"></a>
  <a href="#tests"><img alt="Tests de bout en bout : 49 sur 49" src="https://img.shields.io/badge/tests%20de%20bout%20en%20bout-49%2F49-16a34a"></a>
  <a href="#confidentialité"><img alt="Aucune télémétrie" src="https://img.shields.io/badge/t%C3%A9l%C3%A9m%C3%A9trie-aucune-334155"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>Français</b></p>

CryptPad fournit sa suite bureautique par OnlyOffice : lourd à installer, et
optionnel depuis 2024. Les apps Craft sont des éditeurs bureautiques libres, écrits
en Rust, qui tournent dans le navigateur en WebAssembly et lisent et écrivent
nativement le `.docx`, le `.xlsx` et le `.pptx`. **cryptpad-craft les branche dans
CryptPad** : les trois entrées bureautiques du Drive ouvrent un éditeur Craft, quatre
autres apps Craft deviennent de nouveaux types de documents, et tout le reste reste
CryptPad : le Drive, le partage, les droits, les mots de passe, l'historique, les
modèles et le chiffrement de bout en bout.

<p align="center">
  <img src="docs/images/drive-new.png" alt="Le Drive de CryptPad et son menu Nouveau : Document, Tableur, Présentation, PDF, Montage vidéo, Design d'interface et DAO" width="100%">
</p>

## Les apps

| App CryptPad | Éditeur | Enregistré en |
|---|---|---|
| Document | [WordCraft](https://github.com/storytold/wordcraft) | `.docx` (aussi `.odt`, `.rtf`) |
| Tableur | [GridCraft](https://github.com/storytold/gridcraft) | `.xlsx` |
| Présentation | [DeckCraft](https://github.com/storytold/deckcraft) | `.pptx` (ou `.deckcraft`, le format propre de DeckCraft) |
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
    <td><img src="docs/images/pdf.png" alt="Une lettre d'information PDF ouverte dans PdfCraft, dans CryptPad"><p align="center"><b>PDF</b> · PdfCraft</p></td>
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
  <img src="docs/images/architecture.svg" alt="Dans le navigateur, CryptPad héberge un cadre isolé où l'intégration dialogue avec une app Craft par son pont hôte ; les fichiers enregistrés sont chiffrés dans le navigateur et stockés chiffrés sur le serveur" width="100%">
</p>

<sub>Schéma en anglais : le navigateur chiffre et déchiffre, le serveur ne voit que du chiffré.</sub>

- **Stockage chiffré de bout en bout.** Un pad ne contient qu'un petit JSON. Chaque
  enregistrement est un fichier bureautique complet, chiffré dans le navigateur et
  déposé comme blob *lié* au pad, exactement comme les points de contrôle
  d'OnlyOffice. Les 10 dernières versions sont conservées. Le serveur ne voit que
  des blobs chiffrés.
- **Même structure de données qu'OnlyOffice** (`content.hashes`) : les outils de
  CryptPad continuent de fonctionner (changement de mot de passe, purge de
  l'historique, suppression du pad et de ses fichiers, décompte du stockage).
- **L'éditeur** tourne dans une iframe de même origine, dans le bac à sable de
  CryptPad, par le pont hôte des apps Craft (`?host=parent`) : l'app ouvre le
  fichier qu'on lui donne et rend chaque fichier qu'elle enregistre.
- **Enregistrement.** Ctrl+S dans l'éditeur crée une version. Un document modifié est
  enregistré automatiquement au bout d'une minute, et quand l'onglet passe en
  arrière-plan. Les exports (PDF, PNG, CSV…) sont téléchargés, jamais enregistrés
  comme versions.
- **À plusieurs.** CryptPad affiche qui est dans le document. Quand quelqu'un
  enregistre, les autres reçoivent aussitôt la nouvelle version, ou, s'ils ont des
  modifications non enregistrées, un bandeau au lieu de perdre leur travail. **Il n'y
  a pas de coédition en temps réel** : les apps Craft ne l'ont pas. Le dernier
  enregistrement gagne ; la version précédente reste dans l'historique.
- **Les liens en lecture seule** ouvrent le document sans pouvoir enregistrer
  (WordCraft et DeckCraft démarrent en mode lecture).
- **Fonctions du Drive** : *Importer* (`.docx`, `.doc`, `.odt`, `.xlsx`, `.ods`,
  `.csv`, `.pptx`, `.ppt`…), *Exporter* et *Télécharger* rendent le fichier
  enregistré ; les modèles fonctionnent. Un fichier déjà déposé dans le Drive s'ouvre
  dans une app Craft par clic droit → *Ouvrir dans …* ou par le menu *Fichier* de la
  visionneuse : les fichiers de CryptPad sont immuables, on obtient une copie
  modifiable et l'original reste intact. Un PDF ouvert d'un double-clic s'affiche
  directement dans PdfCraft ; y enregistrer crée une copie dans le Drive.

Seuls deux fichiers de CryptPad changent : le script d'amorçage de
`www/{doc,sheet,presentation}/index.html` et de `inner.html` pointe vers
l'intégration. L'amorçage « outer » est celui des apps génériques de CryptPad, plus un
attribut de pad, `linked` : sans lui, le worker de CryptPad relit ces trois types de pads au
moment de les ranger dans le Drive (il y cherche un canal OnlyOffice) et referme au passage le
canal temps réel de l'éditeur, si bien que rien ne serait jamais enregistré. La construction échoue si ces lignes changent en amont, plutôt que de
produire une instance qui chargerait OnlyOffice sans rien dire.

## Montage vidéo avec les médias du Drive

Un document *Montage vidéo* est un projet FilmCraft (`.fcproj`, versionné comme les autres
documents) plus une liste de **références vers des fichiers de votre Drive** : les médias ne
sont jamais copiés.

- **Fichier › Ajouter des médias depuis le Drive** ouvre le sélecteur de CryptPad (vidéo, son,
  images).
- À l'ouverture du projet, ses médias sont déchiffrés dans le navigateur et transmis à
  FilmCraft sous un nom stable *avant* le projet : aucun n'apparaît hors ligne.
- **Les exports vont dans votre Drive** (vidéos, images, sons), pas dans les téléchargements.
- Clic droit sur une vidéo, un son ou une image du Drive → *Ouvrir dans Montage vidéo* crée un
  projet qui le contient déjà.
- Limites du build web 0.21 de FilmCraft : **pas d'export MP4** (son encodeur H.264 exige un
  pool de threads que le navigateur ne fournit pas ; aucun encodeur H.265) : exportez la
  vidéo en QuickTime (ProRes, MJPEG, DNxHR) ou en GIF, le son en WAV, MP3 ou AAC. Un fichier
  est limité à 512 Mo. Un fichier supprimé du Drive apparaît manquant dans le projet.

## Confidentialité

Tout l'intérêt de CryptPad est que le serveur ne voie jamais vos documents. Cette
intégration le préserve :

- les fichiers sont chiffrés et déchiffrés dans le navigateur ; le serveur ne garde que
  des blobs chiffrés ;
- les apps Craft tournent entièrement dans le navigateur et ne font **aucune requête
  réseau** d'elles-mêmes (ni télémétrie, ni recherche de mise à jour). Même si elles
  essayaient, la CSP « office » de CryptPad n'autorise que les deux origines de
  l'instance ;
- les liens des apps (Discord, À propos…) ne s'ouvrent que si on clique dessus.

CryptPad lui-même contacte `accounts.cryptpad.fr` à chaque démarrage, sauf avec
`blockDailyCheck: true` dans `config.js` : l'interrupteur du panneau d'administration ne
s'applique qu'une fois les décrets chargés, après ce premier appel.

## Ajouter une app Craft

Chaque app est décrite dans `craft/types.json` ; `craft/register-types.js` en fait un type
de document CryptPad au build (pages, entrée du menu *Nouveau*, icône, libellés, droits,
traitement façon OnlyOffice pour le changement de mot de passe et les modèles).

```json
{
  "type": "pdfcraft",          "craft": "pdfcraft",      "appLabel": "PdfCraft",
  "label": { "en": "PDF", "fr": "PDF" },                 "icon": "file-type",
  "ext": "pdf", "stored": ["pdf"], "imports": ["pdf"],
  "firstVersion": "import",    "control": true,          "saveCmd": null
}
```

- `firstVersion` : comment un document neuf obtient sa version 1 : `saveAs` (l'app
  accepte un nom de fichier), `saveBytes` (l'app rend ses octets) ou `import`
  (l'utilisateur ouvre un fichier du Drive ou en importe un) ;
- `control` : l'app n'expose `window.<app>` qu'avec `?control` ;
- `saveCmd` : commande de l'enregistrement automatique (`null` : Ctrl+S seulement) ;
- `readView` : commande lancée pour les liens en lecture seule ; `icon` : une icône
  Lucide fournie par CryptPad ;
- `mediaImport` : l'app assemble des médias (FilmCraft) : les fichiers acceptés autres que le
  document rejoignent le projet, les exports sont déposés dans le Drive ;
- `notice` : une clé de `i18n.js` affichée une fois en bandeau d'information ;
- `hostParams` : paramètres ajoutés à l'URL de l'app (FigCraft : `save=managed`, enregistrements
  confirmés) ;
- `saveAsCmd` : la commande « enregistrer sous » de l'app, `$name` étant le nom du fichier
  (`file.saveAs` par défaut) ;
- `afterOpen` : commande lancée après l'ouverture d'un fichier, dont le résultat est ignoré
  (CADCraft nomme le dessin par `saveas` pour que son enregistrement rapide fonctionne).

`firstVersion` peut aussi valoir `app` : l'utilisateur crée le fichier dans l'app (ou en ouvre
un du Drive) et son premier enregistrement devient la version 1 (FigCraft, qui n'a pas d'API de
pilotage dans le navigateur).

Non intégrées : **LightCraft**, dont la version web expérimentale garde sa photothèque en clair
dans le stockage du navigateur et ne documente pas de pont hôte ; **PhotoCraft, VectorCraft,
SoundCraft, DesignCraft, EffectCraft, TextureCraft**, qui n'ont pas encore de pont hôte.

Ajouter ensuite le build web de l'app dans `craft/versions.txt`. Seules les apps qui
implémentent le pont hôte Craft (`?host=parent`) peuvent être ajoutées ainsi.

## Installation

Prérequis : une instance CryptPad lancée avec Docker (image officielle), et des
navigateurs avec WebGL2 ou WebGPU.

1. Construire l'image (elle télécharge les builds web des apps Craft depuis leurs
   releases GitHub et vérifie leur SHA-256) :

   ```sh
   git clone https://github.com/gbuyssens/cryptpad-craft
   cd cryptpad-craft
   docker build --build-arg CRYPTPAD_VERSION=2026.10.0 -t cryptpad-craft:2026.10.0 .
   ```

   La construction affiche la version d'OnlyOffice attendue par CryptPad, par
   exemple `CryptPad attend onlyOffice.availableVersions = ['v9']`.

2. Dans `config/config.js` de l'instance, ajouter :

   ```js
   onlyOffice: { availableVersions: ['v9'] },
   ```

   CryptPad n'affiche Document, Tableur et Présentation que si le serveur annonce
   cette version. Rien d'OnlyOffice n'est installé ni chargé.

3. Remplacer `cryptpad/cryptpad:version-2026.10.0` par `cryptpad-craft:2026.10.0`
   dans le `docker-compose.yml`, puis redémarrer.

Si votre image ajoute ses propres couches (un plugin SSO, par exemple), faites-les
partir de `FROM cryptpad-craft:<version>`.

### Derrière un mandataire inverse

Rien à faire. Les apps Craft sont servies par CryptPad sous
`/common/onlyoffice/craft/`, un chemin qui reçoit déjà la CSP « office » de CryptPad
(`unsafe-eval` est nécessaire pour compiler le WebAssembly). Les `.wasm` sont
précompressés (Brotli et gzip) : laisser passer `Accept-Encoding` et ne pas
recompresser les réponses déjà encodées. Le `.wasm` de WordCraft pèse environ 70 Mo,
15 Mo compressé, puis il est gardé en cache par le navigateur.

## Mise à jour

- **Apps Craft** : modifier `craft/versions.txt` (version et SHA-256 de
  `<app>-web-<version>.zip`, publié dans le `SHA256SUMS.txt` de chaque release),
  reconstruire.
- **CryptPad** : reconstruire avec le nouveau `CRYPTPAD_VERSION`, lancer les tests,
  vérifier la valeur affichée pour `onlyOffice.availableVersions`.

## Tests

`tests/e2e/lancer.sh <image>` démarre un CryptPad jetable sans accès réseau, inscrit
un compte de test et vérifie dans Chromium headless :

- Document, Tableur et Présentation : création de la version 1, saisie et
  enregistrement, rechargement (le fichier rechargé contient le texte), second onglet
  qui suit une nouvelle version, bandeau de conflit, lien en lecture seule et export
  du Drive ;
- PDF : nouveau document depuis un fichier du Drive, et ancien PDF du Drive ouvert
  dans PdfCraft ;
- « Ouvrir dans … » depuis le Drive ;
- Montage vidéo : médias ajoutés depuis le Drive, réouverture sans doublon ni média
  manquant, export déposé dans le Drive ;
- Design d'interface et DAO : première version, enregistrement, rechargement.

Captures et rapport JSON dans `tests/e2e/sortie/`.

`SCRIPT=captures.py tests/e2e/lancer.sh <image>` régénère les captures de ce README
(interface en anglais, contenu de démonstration) dans la même instance jetable.

`tests/sonde/` contient une page hôte minimale et les scripts de sonde qui ont servi à
observer le pont hôte de chaque app Craft hors de CryptPad : c'est le point de départ
pour ajouter une app.

## Limites

- Les apps Craft sont en **alpha**. Gardez des sauvegardes ; vérifiez les documents
  complexes.
- Pas de coédition en temps réel (voir plus haut). Pas de commentaires partagés par
  CryptPad : commentaires et suivi des modifications vivent dans le fichier
  bureautique.
- Les documents créés avec OnlyOffice ne peuvent pas être ouverts (un message le dit).
- L'OCR de PdfCraft tourne dans un Web Worker, qui reçoit la CSP standard de CryptPad
  (sans WebAssembly) : l'OCR peut être indisponible.
- Une version est un fichier complet : une très grosse présentation consomme du
  stockage à chaque enregistrement. Le `maxUploadSize` de CryptPad limite la taille
  d'un document.

## Licence et remerciements

- Ce projet : **AGPL-3.0-or-later**, comme CryptPad. Copyright © 2026 Guyliano Buyssens.
- [CryptPad](https://github.com/cryptpad/cryptpad), XWiki SAS et contributeurs, AGPL-3.0.
- [WordCraft](https://github.com/storytold/wordcraft),
  [GridCraft](https://github.com/storytold/gridcraft),
  [DeckCraft](https://github.com/storytold/deckcraft),
  [PdfCraft](https://github.com/storytold/pdfcraft),
  [FilmCraft](https://github.com/storytold/filmcraft),
  [FigCraft](https://github.com/storytold/figcraft),
  [CADCraft](https://github.com/storytold/cadcraft) : l'équipe ArtCraft, MIT ou
  Apache-2.0. Ils sont téléchargés à la construction depuis leurs releases
  officielles, pas redistribués ici ; leurs licences et notices restent à côté de
  chaque app.
- `tests/fixtures/` : fichiers d'exemple de FigCraft et CADCraft (voir `SOURCES.md`).

## Auteur

<p>
  <b>Guyliano Buyssens</b> · <a href="https://gbuyssens.pro">gbuyssens.pro</a> ·
  <a href="mailto:contact@gbuyssens.pro">contact@gbuyssens.pro</a>
</p>

Questions, bogues et idées sont les bienvenus dans les
[issues](https://github.com/gbuyssens/cryptpad-craft/issues). Un problème dans un éditeur
lui-même relève du dépôt de l'app Craft concernée.
