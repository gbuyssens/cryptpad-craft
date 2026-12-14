// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Export d'un document Craft sans l'ouvrir (Drive : « Télécharger », sauvegarde
// complète du compte). Rend la dernière version enregistrée, telle quelle.
define([
    '/common/craft/apps.js',
    '/common/craft/files.js',
], function (Apps, Files) {
    return {
        make: function (type) {
            var def = Apps[type];
            var module = {
                ext: '.' + def.ext,
                exts: ['.' + def.ext]
            };
            module.main = function (userDoc, cb) {
                var last = Files.lastCheckpoint(userDoc);
                if (!userDoc || !userDoc.craft || !last) { return void cb(''); }
                var name = (userDoc.craft && userDoc.craft.name) || ('document.' + def.ext);
                var ext = Apps.extOf(name) || def.ext;
                Files.fetch(last.cp.file).then(function (res) {
                    cb(new Blob([res.bytes], { type: Apps.mime(ext) }), '.' + ext);
                }, function (err) {
                    console.error('CRAFT_EXPORT', err);
                    cb('');
                });
            };
            return module;
        }
    };
});
