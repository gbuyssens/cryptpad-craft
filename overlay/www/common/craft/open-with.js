// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// « Ouvrir dans … » pour un fichier déposé dans le Drive : CryptPad crée un
// nouveau document du type choisi à partir du fichier (fromFileData), que
// l'intégration Craft déchiffre et prend comme première version. Le fichier
// d'origine reste tel quel (un fichier déposé est immuable dans CryptPad).
// Utilisé par la visionneuse de fichiers (www/file/inner.js, patché au build).
define([
    '/common/common-hash.js',
    '/customize/messages.js',
    '/common/craft/apps.js',
], function (Hash, Messages, Apps) {
    var OpenWith = {};

    // Types Craft capables d'ouvrir ce fichier
    OpenWith.typesFor = function (fileType, title) {
        var ext = Apps.extOf(title);
        var mime = String(fileType || '');
        return Apps.types().filter(function (type) {
            var def = Apps[type];
            if (def.imports.indexOf(ext) !== -1) { return true; }
            return def.imports.some(function (e) {
                var m = Apps.mime(e);
                return m !== 'application/octet-stream' && m === mime;
            });
        });
    };

    OpenWith.open = function (common, type, fileData) {
        var href = Hash.hashToHref('', type);
        common.openURL(Hash.getNewPadURL(href, { d: fileData }));
    };

    // Entrées « Ouvrir dans … » dans le menu Fichier de la visionneuse
    OpenWith.addViewerEntries = function (common, toolbar, UIElements, fileData) {
        if (!common.isLoggedIn()) { return; } // ces types sont réservés aux comptes
        var AppConfig = common.getAppConfig();
        OpenWith.typesFor(fileData.fileType, fileData.title).forEach(function (type) {
            var label = Messages.type && Messages.type[type] || Apps[type].appLabel;
            var text = Messages._getKey ? Messages._getKey('fc_openIn', [label]) : label;
            var $btn = common.createButton('', true, {
                icon: (AppConfig.applicationsIcon || {})[type] || 'select',
                text: String(text).replace(/<[^>]*>/g, ''),
                name: 'craftopen-' + type
            }, function () { OpenWith.open(common, type, fileData); });
            toolbar.$drawer.prepend(UIElements.getEntryFromButton($btn));
        });
    };

    return OpenWith;
});
