// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Les apps Craft branchées dans CryptPad, par type de document. La table vient
// de craft/types.json, transformée au build en /common/craft/types.js :
//   stored  : extensions conservées comme fichier du document (une version)
//   imports : extensions acceptées par « Importer » et « Choisir dans le Drive »
// Tout autre fichier que l'app rend (PDF, PNG, CSV…) est une copie : il est
// téléchargé, jamais enregistré comme version.
define([
    '/common/craft/types.js'
], function (Types) {
    var MIME = {
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        odt: 'application/vnd.oasis.opendocument.text',
        rtf: 'application/rtf',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        pdf: 'application/pdf',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        svg: 'image/svg+xml',
        gif: 'image/gif',
        webp: 'image/webp',
        mp4: 'video/mp4',
        m4v: 'video/mp4',
        mov: 'video/quicktime',
        webm: 'video/webm',
        mkv: 'video/x-matroska',
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        wav: 'audio/wav',
        ogg: 'audio/ogg',
        flac: 'audio/flac',
        srt: 'application/x-subrip',
        vtt: 'text/vtt',
        fcproj: 'application/json'
    };

    var Apps = {};
    Object.keys(Types).forEach(function (type) { Apps[type] = Types[type]; });

    Apps.types = function () { return Object.keys(Types); };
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
        return '/common/onlyoffice/craft/' + Types[type].craft + '/index.html';
    };

    return Apps;
});
