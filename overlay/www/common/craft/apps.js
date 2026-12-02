// SPDX-FileCopyrightText: 2026 cryptpad-craft contributors
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Correspondance entre les types de documents de CryptPad et les apps Craft.
//   stored : extensions conservées comme fichier du document (une version)
//   imports : extensions acceptées par le bouton « Importer » de CryptPad
// Tout autre fichier que l'app rend (PDF, PNG, Markdown…) est une copie : il
// est téléchargé, jamais enregistré comme version.
define([], function () {
    var MIME = {
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        odt: 'application/vnd.oasis.opendocument.text',
        rtf: 'application/rtf',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        deckcraft: 'application/octet-stream',
        pdf: 'application/pdf',
        png: 'image/png'
    };

    var Apps = {
        doc: {
            craft: 'wordcraft',
            label: 'WordCraft',
            ext: 'docx',
            stored: ['docx', 'odt', 'rtf'],
            imports: ['docx', 'dotx', 'doc', 'odt', 'rtf', 'html', 'htm', 'md', 'tex', 'txt']
        },
        sheet: {
            craft: 'gridcraft',
            label: 'GridCraft',
            ext: 'xlsx',
            stored: ['xlsx'],
            imports: ['xlsx', 'xlsm', 'xltx', 'xlsb', 'ods', 'csv', 'tsv']
        },
        presentation: {
            craft: 'deckcraft',
            label: 'DeckCraft',
            ext: 'pptx',
            stored: ['pptx', 'deckcraft'],
            imports: ['pptx', 'potx', 'ppsx', 'ppt', 'pot', 'pps', 'deckcraft']
        }
    };

    Apps.mime = function (ext) {
        return MIME[String(ext || '').toLowerCase()] || 'application/octet-stream';
    };
    Apps.extOf = function (name) {
        var m = /\.([^./\\]+)$/.exec(String(name || ''));
        return m ? m[1].toLowerCase() : '';
    };
    Apps.baseName = function (name) {
        return String(name || '').split(/[\\/]/).pop();
    };
    // Version du format de contenu, rangée dans content.hashes[i].version
    Apps.CP_VERSION = 'craft-1';
    // URL des builds web, sous un chemin qui reçoit la CSP « office » de CryptPad
    Apps.frameUrl = function (type) {
        return '/common/onlyoffice/craft/' + Apps[type].craft + '/index.html';
    };

    return Apps;
});
