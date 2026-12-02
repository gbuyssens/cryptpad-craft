// SPDX-FileCopyrightText: 2026 cryptpad-craft contributors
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
            close: 'Close'
        },
        fr: {
            untitled: 'Sans titre',
            loading: 'Chargement de {0}…',
            opening: 'Ouverture du document…',
            saving: 'Enregistrement…',
            savedAt: 'Enregistré à {0}',
            unsaved: 'Modifications non enregistrées',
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
