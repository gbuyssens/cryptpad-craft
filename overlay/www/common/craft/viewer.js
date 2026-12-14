// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Visionneuse de fichiers du Drive (www/file, patchée au build) : un fichier qu'une
// app Craft déclarée « viewer » sait lire (un PDF → PdfCraft) s'affiche dans cette
// app au lieu de l'aperçu de CryptPad. Un fichier déposé étant immuable, un
// enregistrement crée une copie dans le Drive ; « Créer un document » en fait un
// document Craft avec historique des versions.
define([
    'jquery',
    '/customize/messages.js',
    '/common/hyperscript.js',
    '/common/common-interface.js',
    '/common/craft/apps.js',
    '/common/craft/i18n.js',
    '/common/craft/open-with.js',
    '/common/craft/files.js',
    '/components/file-saver/FileSaver.min.js',
], function ($, Messages, h, UI, Apps, I18n, OpenWith, Files, FileSaver) {
    var t = I18n.make(Messages._languageUsed);
    var saveAs = (typeof(FileSaver) === 'function' && FileSaver) || window.saveAs;
    var Viewer = {};

    Viewer.typeFor = function (meta) {
        meta = meta || {};
        return OpenWith.typesFor(meta.type, meta.name).filter(function (type) {
            return Apps[type].viewer;
        })[0];
    };

    var toU8 = function (content) {
        if (content instanceof Uint8Array) { return Promise.resolve(content); }
        return content.arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
    };

    var copyName = function (name) {
        var ext = Apps.extOf(name);
        var base = ext ? name.slice(0, -(ext.length + 1)) : name;
        return base + t('copySuffix') + (ext ? '.' + ext : '');
    };

    var uploadToDrive = function (common, name, bytes) {
        return new Promise(function (resolve, reject) {
            var fm = common.createFileManager({
                noHandlers: true,
                onUploaded: function (ev, data) {
                    if (ev && typeof(ev.callback) === 'function') { ev.callback(data); }
                },
                onError: reject
            });
            var blob = new Blob([bytes], { type: Apps.mime(Apps.extOf(name)) });
            blob.name = name;
            fm.handleFile(blob, {
                callback: function (data) {
                    if (data && data.url) { resolve(data.url); } else { reject('UPLOAD_NO_URL'); }
                }
            }, { name: name, owned: true });
        });
    };

    // Dès les métadonnées du fichier (avant que l'aperçu de CryptPad ne le rende) : on
    // le déchiffre nous-mêmes et on l'affiche aussitôt dans l'app
    Viewer.takeOverEarly = function (common, $dlview, meta, fileData) {
        if (Viewer.active || !Viewer.typeFor(meta)) { return false; }
        return show(common, $dlview, meta, fileData, Files.fetch(fileData.href, {
            password: fileData.password
        }).then(function (res) { return res.bytes; }));
    };

    // Repli, une fois l'aperçu de CryptPad terminé
    Viewer.takeOver = function (common, $dlview, decrypted, fileData) {
        if (Viewer.active || !decrypted || !decrypted.content) { return false; }
        return show(common, $dlview, decrypted.metadata || {}, fileData, toU8(decrypted.content));
    };

    var show = function (common, $dlview, meta, fileData, bytesPromise) {
        var type = Viewer.typeFor(meta);
        if (!type) { return false; }
        Viewer.active = true;
        var DEF = Apps[type];
        var name = Apps.baseName(meta.name || fileData.title || ('document.' + DEF.ext));
        var loggedIn = common.isLoggedIn();
        var user = common.getMetadataMgr().getUserData() || {};

        var $frame = $(h('iframe', {
            title: DEF.appLabel,
            allow: 'fullscreen; clipboard-write',
            allowfullscreen: 'true',
            style: 'flex: 1; width: 100%; border: 0; display: block; background: #e6e6e6;'
        }));
        var $banner = $(h('div.cp-app-craft-viewer-banner', {
            style: 'display: flex; align-items: center; gap: 10px; padding: 6px 12px; font-size: 13px;' +
                   'background: #e8f0fe; color: #1a2a4a; border-bottom: 1px solid rgba(0,0,0,0.1);'
        }, [h('span', { style: 'flex: 1;' }, t(loggedIn ? 'viewerInfo' : 'viewerInfoAnon', [DEF.appLabel]))]));
        if (loggedIn) {
            var label = (Messages.type && Messages.type[type]) || DEF.appLabel;
            $banner.append($(h('button.btn.btn-primary', t('createDoc', [label]))).click(function () {
                OpenWith.open(common, type, fileData);
            }));
        }
        var toolbarHeight = $('#cp-toolbar').height() || 0;
        var $box = $(h('div#cp-app-craft-viewer', {
            style: 'position: absolute; left: 0; bottom: 0; width: 100vw; display: flex; flex-flow: column;' +
                   'height: calc(100vh - ' + toolbarHeight + 'px);'
        }, [$banner[0], $frame[0]]));

        $dlview.hide();
        $dlview.after($box);
        bytesPromise.then(function (bytes) {
            var p = new URLSearchParams();
            p.set('host', 'parent');
            p.set('author', user.name || '');
            if (DEF.control) { p.set('control', ''); }
            Object.keys(DEF.hostParams || {}).forEach(function (k) { p.set(k, DEF.hostParams[k]); });
            var post = function (msg, transfer) {
                $frame[0].contentWindow.postMessage(msg, window.location.origin, transfer || []);
            };
            window.addEventListener('message', function (ev) {
                if (ev.source !== $frame[0].contentWindow || ev.origin !== window.location.origin) { return; }
                var d = ev.data;
                if (!d || typeof(d.type) !== 'string' || d.type.indexOf(DEF.craft + ':') !== 0) { return; }
                var kind = d.type.slice(DEF.craft.length + 1);
                if (kind === 'ready') {
                    var copy = bytes.slice();
                    post({ type: DEF.craft + ':open', name: name, bytes: copy.buffer }, [copy.buffer]);
                } else if (kind === 'save' && d.bytes) {
                    var out = new Uint8Array(d.bytes);
                    var outName = Apps.baseName(d.name) || name;
                    var isDoc = DEF.stored.indexOf(Apps.extOf(outName)) !== -1;
                    if (!loggedIn) { return void saveAs(new Blob([out]), outName); }
                    if (!isDoc) { return void saveAs(new Blob([out], { type: Apps.mime(Apps.extOf(outName)) }), outName); }
                    var target = copyName(outName);
                    UI.log(t('exporting', [target]));
                    uploadToDrive(common, target, out).then(function (href) {
                        Viewer.lastCopy = { name: target, href: href }; // pour les tests
                        UI.log(t('copySaved', [target]));
                        if (d.id !== undefined) { post({ type: DEF.craft + ':saved', id: d.id }); }
                    }, function (err) {
                        console.error('CRAFT_VIEWER_COPY', err);
                        UI.warn(t('exportError', [target]));
                        saveAs(new Blob([out]), target);
                    });
                }
            });
            $frame.attr('src', window.location.origin + Apps.frameUrl(type) + '?' + p.toString());
        }, function (err) {
            console.error('CRAFT_VIEWER', err); // retour à l'aperçu de CryptPad
            Viewer.active = false;
            $box.remove();
            $dlview.show();
        });
        return true;
    };

    return Viewer;
});
