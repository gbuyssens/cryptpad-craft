// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Textes de l'intégration. CryptPad choisit la langue (Messages._languageUsed) ;
// toute langue absente retombe sur l'anglais.
define([], function () {
    var STRINGS = {
        en: {
            untitled: 'Untitled',
            loading: 'Loading {0}…',
            opening: 'Opening the document…',
            saving: 'Saving…',
            savedAt: 'Saved at {0}',
            unsaved: 'Unsaved changes',
            unsavedCtrlS: 'Unsaved changes: press Ctrl+S',
            offline: 'Offline: changes not saved',
            presenceEditing: '{0} editing',
            penHeldBy: '{0} is editing this document: you follow their changes live.',
            penAsk: 'Ask to edit',
            penAsked: 'Request sent…',
            penRequested: '{0} would like to edit: your changes are being saved, then it is their turn.',
            penTaken: '{0} is now editing.',
            penPassing: 'The pen passes to {0}…',
            penComing: 'Your turn: loading the latest version…',
            penConflict: '{0} started editing at the same time and keeps the document. Your changes stay in this window but will not be saved until it is your turn.',
            readOnlyShort: 'Read only',
            saveErrorShort: 'Not saved',
            saveError: 'The document could not be saved: {0}',
            readOnlySaved: 'Read-only document: a copy was downloaded ({0}).',
            offlineSaved: 'Offline: a copy was downloaded ({0}). Save again once reconnected.',
            failed: '{0} could not start: {1}. A browser with WebGL2 or WebGPU is required.',
            openError: 'The document could not be opened: {0}',
            legacy: 'This document was created with OnlyOffice and cannot be opened here.',
            emptyReadOnly: 'This document is still empty.',
            remoteVersion: '{0} saved a new version at {1}. Opening it discards your unsaved changes; if you save instead, your version becomes the latest and theirs stays in the history.',
            loadRemote: 'Open their version',
            nothingToExport: 'Nothing to export yet: save the document first.',
            exportDirty: 'Unsaved changes are not included in the export.',
            convertManual: 'Save the document (Ctrl+S) to keep it as .{0}.',
            importNeeded: 'This {0} is empty: open a file from your Drive, or use File › Import.',
            pickFromDrive: 'Choose from the Drive',
            newInApp: 'Create a file in {0} or open one from your Drive, then save it (Ctrl+S): it becomes this document.',
            mediaEmpty: "This project is empty. Add your videos, sounds and pictures from your Drive: FilmCraft's own media browser cannot see your CryptPad files.",
            copyingLocal: 'Copying {0} imported file(s) to your Drive…',
            copiedLocal: 'Imported files copied to your Drive: the project will find them next time.',
            viewerInfo: 'Drive file opened in {0}. Saving creates a copy in your Drive; to keep a version history, create a document.',
            viewerInfoAnon: 'File opened in {0}. Saving downloads a copy.',
            createDoc: 'Create a {0} document',
            copySaved: 'Copy saved in your Drive: {0}',
            copySuffix: ' (edited)',
            addMedia: 'Add media from the Drive',
            loadingMedia: 'Loading media ({0}/{1})…',
            mediaMissing: 'Media not found (deleted from the Drive?): {0}',
            mediaTooBig: '{0} is larger than 512 MB, the limit of the editor in a browser.',
            mediaAdded: '{0} added to the project',
            mediaAlready: '{0} is already in the project',
            exporting: 'Sending {0} to your Drive…',
            exported: 'Export saved in your Drive: {0}',
            exportError: '{0} could not be stored in the Drive: it was downloaded instead.',
            exportNotice: 'In a browser, FilmCraft cannot export MP4 (H.264) yet: export video as QuickTime (.mov: ProRes or MJPEG) or GIF, sound as WAV, MP3 or AAC. Exports are saved in your Drive.',
            close: 'Close'
        },
        fr: {
            untitled: 'Sans titre',
            loading: 'Chargement de {0}…',
            opening: 'Ouverture du document…',
            saving: 'Enregistrement…',
            savedAt: 'Enregistré à {0}',
            unsaved: 'Modifications non enregistrées',
            unsavedCtrlS: 'Modifications non enregistrées : Ctrl+S',
            offline: 'Hors ligne : modifications non enregistrées',
            presenceEditing: '{0} modifie',
            penHeldBy: '{0} modifie ce document : vous suivez ses changements en direct.',
            penAsk: 'Demander la main',
            penAsked: 'Demande envoyée…',
            penRequested: '{0} demande la main : vos modifications sont enregistrées, puis la main lui passe.',
            penTaken: '{0} a maintenant la main.',
            penPassing: 'La main passe à {0}…',
            penComing: 'La main vous revient : chargement de la dernière version…',
            penConflict: '{0} a commencé à modifier en même temps et garde la main. Vos modifications restent dans cette fenêtre, mais ne seront enregistrées qu’à votre tour.',
            readOnlyShort: 'Lecture seule',
            saveErrorShort: 'Non enregistré',
            saveError: "Le document n'a pas pu être enregistré : {0}",
            readOnlySaved: 'Document en lecture seule : une copie a été téléchargée ({0}).',
            offlineSaved: 'Hors ligne : une copie a été téléchargée ({0}). Enregistrez de nouveau une fois reconnecté.',
            failed: "{0} n'a pas pu démarrer : {1}. Il faut un navigateur avec WebGL2 ou WebGPU.",
            openError: "Le document n'a pas pu être ouvert : {0}",
            legacy: 'Ce document a été créé avec OnlyOffice et ne peut pas être ouvert ici.',
            emptyReadOnly: 'Ce document est encore vide.',
            remoteVersion: "{0} a enregistré une nouvelle version à {1}. L'ouvrir abandonne vos modifications non enregistrées ; si vous enregistrez, votre version devient la plus récente et la sienne reste dans l'historique.",
            loadRemote: 'Ouvrir sa version',
            nothingToExport: "Rien à exporter pour l'instant : enregistrez d'abord le document.",
            exportDirty: "Les modifications non enregistrées ne sont pas dans l'export.",
            convertManual: 'Enregistrez le document (Ctrl+S) pour le garder en .{0}.',
            importNeeded: 'Ce {0} est vide : ouvrez un fichier de votre Drive, ou passez par Fichier › Importer.',
            pickFromDrive: 'Choisir dans le Drive',
            newInApp: 'Créez un fichier dans {0} ou ouvrez-en un depuis votre Drive, puis enregistrez-le (Ctrl+S) : il devient ce document.',
            mediaEmpty: "Ce projet est vide. Ajoutez vos vidéos, sons et images depuis votre Drive : le navigateur de médias de FilmCraft ne voit pas vos fichiers CryptPad.",
            copyingLocal: 'Copie de {0} fichier(s) importé(s) dans votre Drive…',
            copiedLocal: 'Fichiers importés copiés dans votre Drive : le projet les retrouvera à la prochaine ouverture.',
            viewerInfo: 'Fichier du Drive ouvert dans {0}. Un enregistrement crée une copie dans votre Drive ; pour garder un historique des versions, créez un document.',
            viewerInfoAnon: 'Fichier ouvert dans {0}. Un enregistrement télécharge une copie.',
            createDoc: 'Créer un document {0}',
            copySaved: 'Copie enregistrée dans votre Drive : {0}',
            copySuffix: ' (modifié)',
            addMedia: 'Ajouter des médias depuis le Drive',
            loadingMedia: 'Chargement des médias ({0}/{1})…',
            mediaMissing: 'Médias introuvables (supprimés du Drive ?) : {0}',
            mediaTooBig: "{0} dépasse 512 Mo, la limite de l'éditeur dans un navigateur.",
            mediaAdded: '{0} ajouté au projet',
            mediaAlready: '{0} est déjà dans le projet',
            exporting: 'Envoi de {0} vers votre Drive…',
            exported: 'Export enregistré dans votre Drive : {0}',
            exportError: "{0} n'a pas pu être déposé dans le Drive : il a été téléchargé.",
            exportNotice: "Dans un navigateur, FilmCraft n'exporte pas encore en MP4 (H.264) : exportez la vidéo en QuickTime (.mov : ProRes ou MJPEG) ou en GIF, le son en WAV, MP3 ou AAC. Les exports sont enregistrés dans votre Drive.",
            close: 'Fermer'
        }
    };

    return {
        lang: function (lang) { return String(lang || 'en').toLowerCase().split(/[-_]/)[0]; },
        make: function (lang) {
            var base = String(lang || 'en').toLowerCase().split(/[-_]/)[0];
            var table = STRINGS[base] || STRINGS.en;
            return function (key, args) {
                var s = table[key] || STRINGS.en[key] || key;
                return s.replace(/\{(\d+)\}/g, function (all, i) {
                    return (args && args[i] !== undefined) ? String(args[i]) : '';
                });
            };
        }
    };
});
