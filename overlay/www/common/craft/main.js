// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Amorçage « outer » (origine principale) des documents Craft : celui des apps
// génériques de CryptPad (sframe-app-outer.js), plus un attribut de pad.
//
// Pourquoi l'attribut `linked` : pour Document, Tableur et Présentation, le
// worker de CryptPad cherche, au rangement du pad dans le Drive, le canal temps
// réel d'OnlyOffice (async-store.js, getRtChannelFromPad) en relisant le pad par
// Cryptget sur la même connexion réseau ; en refermant ce canal, il coupe celui
// de l'éditeur (NO_SUCH_CHANNEL : plus rien n'est enregistré). OnlyOffice
// l'évite en déclarant ses pads « liés » ; c'est exactement notre modèle (les
// fichiers sont des blobs liés au pad, sans canal temps réel séparé).
define([
    '/components/nthen/index.js',
    '/api/config',
    '/common/dom-ready.js',
    '/common/sframe-common-outer.js'
], function (nThen, ApiConfig, DomReady, SFCommonO) {
    var isIntegration = Boolean(window.CP_integration_outer);
    var integration = window.CP_integration_outer || {};
    var hash, href;
    nThen(function (waitFor) {
        DomReady.onReady(waitFor());
    }).nThen(function (waitFor) {
        var lang = integration && integration.config && integration.config.editorConfig &&
                   integration.config.editorConfig.lang;
        var obj = SFCommonO.initIframe(waitFor, true, integration.pathname, lang);
        href = obj.href;
        hash = obj.hash;
        if (isIntegration) {
            href = integration.href;
            hash = integration.hash;
        }
    }).nThen(function () {
        var channels = { linked: true };
        SFCommonO.start({
            noDrive: true,
            hash: hash,
            href: href,
            useCreationScreen: !isIntegration,
            messaging: true,
            addRpc: function (sframeChan, Cryptpad) {
                Cryptpad.otherPadAttrs = channels;
                // Modifications pas encore enregistrées dans un fichier (l'app les a,
                // le serveur pas encore) : le navigateur demande confirmation avant de
                // quitter la page, et l'enregistrement part aussitôt. Ici, dans la page
                // principale, car un cadre isolé ne peut pas toujours afficher ce dialogue.
                var unsaved = false;
                sframeChan.on('EV_CRAFT_UNSAVED', function (state) { unsaved = Boolean(state); });
                window.addEventListener('beforeunload', function (e) {
                    if (!unsaved) { return; }
                    sframeChan.event('EV_CRAFT_SAVE_NOW');
                    e.preventDefault();
                    e.returnValue = '';
                    return '';
                });
            },
            getPropChannels: function () { return channels; },
            integration: isIntegration,
            integrationUtils: integration.utils,
            integrationConfig: integration.config || {},
            initialState: integration.initialState || undefined
        });
    });
});
