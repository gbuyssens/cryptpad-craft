// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Document, Tableur et Présentation de CryptPad édités par les apps Craft
// (WordCraft, GridCraft, DeckCraft) au lieu d'OnlyOffice.
//
// Modèle de stockage, calqué sur celui d'OnlyOffice dans CryptPad :
//   - le pad (canal chiffré) ne contient qu'un petit JSON :
//       { craft: { app, name, rev, savedAt, savedBy, channel },
//         hashes: { <n>: { file, rtChannel, version } } }
//   - chaque enregistrement est un fichier bureautique complet (.docx, .xlsx,
//     .pptx), chiffré dans le navigateur et déposé comme blob « lié » au pad ;
//     content.hashes en garde les 10 derniers (historique des versions) ;
//   - le serveur ne voit que des blobs chiffrés, comme pour OnlyOffice.
// Gardant la forme `hashes` d'OnlyOffice, le changement de mot de passe, la
// purge de l'historique et la suppression du pad fonctionnent sans retouche.
//
// L'app Craft tourne dans une iframe de même origine (?host=parent) : elle
// nous rend chaque fichier qu'elle « enregistre » (message <app>:save).
define([
    'jquery',
    '/common/sframe-app-framework.js',
    '/common/common-util.js',
    '/common/common-hash.js',
    '/common/common-interface.js',
    '/common/hyperscript.js',
    '/common/common-ui-elements.js',
    '/customize/messages.js',
    '/common/craft/apps.js',
    '/common/craft/files.js',
    '/common/craft/i18n.js',
    '/common/craft/presence.js',
    '/components/file-saver/FileSaver.min.js',
    'less!/common/craft/app-craft.less',
], function ($, Framework, Util, Hash, UI, h, UIElements, Messages, Apps, Files, I18n, Presence, FileSaver) {
    var TYPE = window.location.pathname.split('/')[1];
    var DEF = Apps[TYPE];
    if (!DEF) { throw new Error('CRAFT_UNKNOWN_TYPE ' + TYPE); }

    var MAX_VERSIONS = 10;          // comme les points de contrôle OnlyOffice
    var AUTOSAVE_MS = 4 * 1000;     // enregistrement auto quelques secondes après une modification
    // Les enregistrements automatiques d'une même personne, rapprochés, remplacent la
    // version automatique précédente au lieu d'en créer une : sans cela, à quelques
    // secondes d'intervalle, les 10 versions de l'historique ne couvriraient qu'une minute.
    var COALESCE_MS = 10 * 60 * 1000;
    // Suivi en direct : au plus un rechargement de l'app toutes les FOLLOW_MIN_MS. Recharger
    // une app Craft (WebAssembly) prend quelques secondes : à chaque enregistrement de qui
    // a la main (toutes les 4 s en pleine frappe), elle ne finirait jamais de se charger.
    var FOLLOW_MIN_MS = 8 * 1000;
    // Les apps qui savent ouvrir une version sur place (types.json, replaceOpen, #11) ne se
    // rechargent pas : on peut suivre de plus près.
    var FOLLOW_IN_PLACE_MS = 3 * 1000;
    var t = I18n.make(Messages._languageUsed);
    var saveAs = (typeof(FileSaver) === 'function' && FileSaver) || window.saveAs;

    var APP = window.APP = {
        type: TYPE,
        content: null,          // dernier contenu connu du pad
        loadedKey: null,        // lien de la version affichée ('blank' : document neuf)
        currentBytes: null,     // octets de la version affichée
        currentName: null,      // nom de fichier de la version affichée
        appReady: false,
        dirty: false,
        pendingOpen: null,      // { name, bytes } à envoyer à l'app quand elle est prête
        afterReady: null,       // action à lancer une fois l'app prête
        committing: false,
        pendingCommit: null,
        autoPending: 0,         // heure de la demande d'autosave en attente de réponse (0 : aucune)
        unsavedSent: null,      // dernier état « non enregistré » transmis à la page principale
        loadToken: 0,
        mediaCache: {}          // médias déchiffrés, par nom stable
    };

    var framework, common, metadataMgr, privateData, linkedModule, Pen;
    var $frame, $loading, $banner, $status, $pen, $presence;

    // ---------------------------------------------------------------- outils

    var clone = function (o) { return JSON.parse(JSON.stringify(o || {})); };
    var emptyContent = function () {
        return { craft: { app: DEF.craft, v: 1 }, hashes: {} };
    };
    var userName = function () {
        var u = metadataMgr && metadataMgr.getUserData();
        return (u && u.name) || Messages.anonymous || 'Anonyme';
    };
    var sanitize = function (s) {
        return String(s || '').replace(/[\\/?%*:|"<>\x00-\x1f]/g, '_').trim().slice(0, 120) || 'document';
    };
    var titleName = function (ext) {
        var md = metadataMgr.getMetadataLazy() || {};
        return sanitize(md.title || md.defaultTitle || t('untitled')) + '.' + (ext || DEF.ext);
    };
    var canSave = function () {
        return framework && !framework.isReadOnly() && !framework.isLocked();
    };
    var api = function () {
        try { return $frame[0].contentWindow[DEF.craft]; } catch (e) { return null; }
    };
    var exec = function (cmd, params) {
        var a = api();
        if (!a || typeof(a.execute) !== 'function') { return Promise.reject('NO_API'); }
        return Promise.resolve(a.execute(cmd, params || {}));
    };
    var fmtTime = function (ts) {
        try {
            return new Date(ts).toLocaleTimeString(Messages._languageUsed || undefined,
                { hour: '2-digit', minute: '2-digit' });
        } catch (e) { return ''; }
    };
    var download = function (bytes, name) {
        var ext = Apps.extOf(name);
        saveAs(new Blob([bytes], { type: Apps.mime(ext) }), name);
    };

    // ------------------------------------------------------- interface (DOM)

    var setStatus = function (state, extra) {
        if (!$status) { return; }
        var text = '';
        if (state === 'saving') { text = t('saving'); }
        else if (state === 'saved') { text = t('savedAt', [fmtTime(extra || Date.now())]); }
        else if (state === 'dirty') { text = t(DEF.saveCmd ? 'unsaved' : 'unsavedCtrlS'); }
        else if (state === 'offline') { text = t('offline'); }
        else if (state === 'readonly') { text = t('readOnlyShort'); }
        else if (state === 'error') { text = t('saveErrorShort'); }
        $status.attr('data-state', state || '').text(text);
    };
    // Le travail que l'app a et que le serveur n'a pas encore
    var hasUnsaved = function () {
        if (framework && framework.isReadOnly()) { return false; }
        return Boolean(APP.dirty || APP.committing || APP.pendingCommit || APP.mediaSyncing || APP.syncing);
    };
    var notifyUnsaved = function () {
        var state = hasUnsaved();
        if (state === APP.unsavedSent || !common) { return; }
        APP.unsavedSent = state;
        common.getSframeChannel().event('EV_CRAFT_UNSAVED', state);
        if (Pen) { Pen.publish(); }
    };
    // Remplace l'indicateur de CryptPad sous le titre, qui ne dit que si le pad est
    // synchronisé : « Enregistré » ne doit s'afficher que si le fichier l'est.
    var refreshStatus = function () {
        notifyUnsaved();
        if (framework && framework.isReadOnly()) { return setStatus('readonly'); }
        if (APP.committing || APP.mediaSyncing || APP.syncing) { return setStatus('saving'); }
        if (APP.dirty) { return setStatus(framework && framework.isLocked() ? 'offline' : 'dirty'); }
        var c = APP.content && APP.content.craft;
        if (c && c.savedAt) { return setStatus('saved', c.savedAt); }
        setStatus('');
    };
    var showLoading = function (text) {
        if (!text) { $loading.hide(); return; }
        $loading.find('.cp-app-craft-loading-text').text(text);
        $loading.show();
    };
    var hideBanner = function () { APP.bannerKind = null; $banner.empty().hide(); };
    // kind : à quoi sert le bandeau, pour ne masquer que ceux qu'une action rend caducs
    var hideBannerIf = function (kinds) {
        if (kinds.indexOf(APP.bannerKind) !== -1) { hideBanner(); }
    };
    var showBanner = function (text, actions, level, kind) {
        APP.bannerKind = kind || null;
        $banner.empty().attr('data-level', level || 'info');
        $banner.append(h('span.cp-app-craft-banner-text', text));
        (actions || []).forEach(function (a) {
            var b = h('button.btn.' + (a.primary ? 'btn-primary' : 'btn-default'), a.label);
            $(b).click(a.onClick);
            $banner.append(b);
        });
        $banner.append($(h('button.cp-app-craft-banner-close', { title: t('close'), 'aria-label': t('close') }, '×')).click(hideBanner));
        $banner.css('display', 'flex');
    };

    // ------------------------------------------- présence et prise de main

    // Une version plus récente que celle affichée attend d'être chargée (suivi en direct)
    var isBehind = function () {
        var last = APP.content && Files.lastCheckpoint(APP.content);
        return Boolean(last && APP.loadedKey && APP.loadedKey !== 'blank' && last.cp.file !== APP.loadedKey);
    };
    var upToDate = function () {
        return Boolean(APP.docOpen) && !isBehind();
    };

    var renderPen = function (st) {
        if (!$frame) { return; }
        APP.penState = st;
        // Verrou : quelqu'un d'autre a la main, on suit sans pouvoir modifier. Un
        // calque par-dessus l'éditeur plutôt que l'attribut inert : Chromium ne rend
        // pas le clavier à l'app quand on retire inert d'une iframe.
        // Verrouillé aussi tant qu'une version plus récente se charge : modifier
        // l'ancienne mènerait droit au conflit.
        var $lock = $('#cp-app-craft-lock');
        if (st.locked || (isBehind() && !APP.dirty)) {
            $lock.show();
            if (document.activeElement === $frame[0]) { $frame[0].blur(); $lock[0].focus(); }
        } else {
            $lock.hide();
        }
        $('body').toggleClass('cp-app-craft-locked', st.locked);
        // Sous le titre : qui modifie en ce moment
        if ($presence) {
            var names = st.editors.map(function (p) { return p.name; });
            var ptext = names.length ? t('presenceEditing', [names.join(', ')]) : '';
            if ($presence.text() !== ptext) { $presence.text(ptext).toggle(Boolean(ptext)); }
        }
        // Barre de la main (reconstruite seulement si elle change : ce rendu revient
        // toutes les 2 s, et un bouton remplacé sous le pointeur ou une région
        // aria-live réannoncée sans cesse gêneraient)
        if (!$pen) { $pen = $('#cp-app-craft-pen'); }
        var text = null, actions = [];
        if (st.yielding) {
            text = t('penRequested', [st.requester]);
        } else if (st.locked && APP.dirty) {
            text = t('penConflict', [st.holder.name]);
        } else if (st.locked && st.passing) {
            text = t('penPassing', [st.holder.name]);
        } else if (st.locked) {
            text = t('penHeldBy', [st.holder.name]);
            actions.push(st.asked ? { label: t('penAsked'), disabled: true }
                : { label: t('penAsk'), onClick: function () { Pen.ask(); } });
        } else if (st.reservedForMe && !st.mine) {
            text = t('penComing');
        }
        var sig = JSON.stringify([text, actions.map(function (a) { return [a.label, Boolean(a.disabled)]; })]);
        if (sig === APP.penSig) {
            text = undefined; // inchangé
        } else {
            APP.penSig = sig;
            $pen.empty();
        }
        if (text === undefined) {
            // rien à redessiner
        } else if (text) {
            $pen.append(h('span.cp-app-craft-pen-text', text));
            actions.forEach(function (a) {
                var b = h('button.btn.btn-default', a.disabled ? { disabled: 'disabled' } : {}, a.label);
                if (a.onClick) { $(b).click(a.onClick); }
                $pen.append(b);
            });
            $pen.css('display', 'flex');
        } else {
            $pen.hide();
        }
        if (st.notice) { UI.log(t(st.notice.key, [st.notice.name])); }
        // La main m'est réservée : charger tout de suite la dernière version, sans
        // attendre le délai du suivi en direct, pour la prendre au plus vite (#7)
        if (st.reservedForMe && isBehind() && APP.docOpen && !APP.dirty) {
            APP.lastFollowLoad = 0;
            clearTimeout(APP.followTimer);
            showCurrent();
        }
        // Main reçue avec des modifications en attente : l'autosave reprend. Seulement
        // au moment où on la reçoit : ce rendu revient toutes les 2 s, et relancer
        // le minuteur à chaque fois l'empêcherait de jamais se déclencher.
        if (st.mine && !APP.penWasMine && APP.dirty) { scheduleAutosave(); }
        APP.penWasMine = st.mine;
    };

    // --------------------------------------------------------- l'app Craft

    // (Re)charge l'app dans l'iframe ; `file` = { name, bytes } à ouvrir.
    var loadFrame = function (file, after) {
        APP.frameLoads = (APP.frameLoads || 0) + 1; // pour les tests (#11)
        APP.appReady = false;
        APP.docOpen = false;    // vrai une fois le fichier réellement ouvert dans l'app
        APP.dirty = false;
        APP.pendingOpen = file || null;
        APP.afterReady = after || null;
        refreshStatus();
        var p = new URLSearchParams();
        p.set('host', 'parent');
        p.set('author', userName());
        if (DEF.control) { p.set('control', ''); } // window.<app> n'existe qu'avec ?control
        Object.keys(DEF.hostParams || {}).forEach(function (k) { p.set(k, DEF.hostParams[k]); });
        showLoading(t('loading', [DEF.appLabel]));
        // URL absolue : le cadre interne de CryptPad a un <base href> vers l'origine
        // principale, or l'app doit être servie par l'origine du bac à sable (la nôtre)
        // pour que le pont hôte, réservé à la même origine, fonctionne.
        $frame.attr('src', window.location.origin + Apps.frameUrl(TYPE) + '?' + p.toString());
    };

    var postToApp = function (msg, transfer) {
        $frame[0].contentWindow.postMessage(msg, window.location.origin, transfer || []);
    };

    var onAppReady = function () {
        APP.appReady = true;
        var f = APP.pendingOpen;
        APP.pendingOpen = null;
        var after = APP.afterReady;
        APP.afterReady = null;
        // Projet de montage : ses médias d'abord, sous leur nom stable, le projet ensuite :
        // il les retrouve ainsi à leur place (/files/<nom>) sans « MEDIA NOT FOUND ».
        var media = (DEF.mediaImport && f) ? mediaList() : [];
        sendMedia(media).then(function () {
            showLoading(false);
            if (f) {
                var copy = f.bytes.slice(); // on garde l'original : l'envoi transfère le tampon
                postToApp({ type: DEF.craft + ':open', name: f.name, bytes: copy.buffer }, [copy.buffer]);
            }
            // Laisse à l'app le temps d'ouvrir le fichier reçu
            (f ? waitDocOpen() : Promise.resolve()).then(function () { setTimeout(function () {
                APP.docOpen = true;
                // Une version arrivée pendant le chargement : on l'ouvre maintenant
                if (APP.followPending) { APP.followPending = false; setTimeout(showCurrent); }
                if (DEF.mediaImport && f && !mediaList().length && !APP.emptyShown && canSave()) {
                    // Projet vide : le navigateur de médias de FilmCraft ne voit pas le Drive
                    APP.emptyShown = true;
                    showBanner(t('mediaEmpty'), [{
                        label: t('addMedia'),
                        primary: true,
                        onClick: function () { pickMedia(); }
                    }], 'info', 'empty');
                } else if (DEF.notice && !APP.noticeShown && !framework.isReadOnly() && $banner.is(':hidden')) {
                    APP.noticeShown = true;
                    showBanner(t(DEF.notice), [], 'info');
                }
                if (framework.isReadOnly() && DEF.readView) {
                    exec(DEF.readView).catch(function () {});
                }
                if (f && !APP.docReadySent) {
                    // Pour « détruire après lecture » : CryptPad attend que le document soit affiché
                    APP.docReadySent = true;
                    common.getSframeChannel().event('EV_OO_DOC_READY');
                }
                if (f) { runAfterOpen(f.name); }
                if (typeof(after) === 'function') { after(); }
            }, f ? 500 : 300); });
        });
    };

    // Ex. CADCraft : un dessin reçu n'a pas de nom de fichier ; un « enregistrer sous » le lui
    // donne. La copie qu'il rend n'est pas une nouvelle version. L'app peut ne pas avoir fini
    // de lire le fichier : on réessaie un moment.
    var runAfterOpen = function (name) {
        if (!DEF.afterOpen || !canSave()) { return; }
        APP.ignoreSaveName = name;
        setTimeout(function () { if (APP.ignoreSaveName === name) { APP.ignoreSaveName = null; } }, 20000);
        var tries = 0;
        var attempt = function () {
            exec(DEF.afterOpen[0], withName(DEF.afterOpen[1], name)).catch(function (e) {
                if (++tries < 15) { return void setTimeout(attempt, 1000); }
                console.warn('CRAFT_AFTER_OPEN', e);
            });
        };
        attempt();
    };

    // ---------------------------------------------- ouvrir sur place (#11)
    //
    // Suivre les enregistrements d'un autre sans recharger l'app : la nouvelle version est
    // envoyée à l'app en cours, qui l'ouvre comme un second document, puis l'ancien est fermé
    // par la commande de l'app (types.json, replaceOpen) : liste des documents et fermeture
    // de l'ancien (WordCraft, GridCraft), ou ancien document en position 0 (DeckCraft,
    // CADCraft). Résout false si l'app ne sait pas faire ou si une étape échoue : on recharge.
    var withValue = function (params, value) {
        return JSON.parse(JSON.stringify(params || {}).replace('"$id"', JSON.stringify(value)));
    };
    var listDocs = function (r) {
        return exec(r.list[0], r.list[1]).then(function (res) {
            var items = r.items ? (res && res[r.items]) : res;
            return Array.isArray(items) ? items : [];
        });
    };
    var fingerprint = function () {
        var a = api();
        if (!a || typeof(a.docInspect) !== 'function') { return Promise.resolve(''); }
        return Promise.resolve(a.docInspect()).then(function (d) {
            var str = JSON.stringify(d) || '';
            return str.length + ':' + str.slice(0, 4000);
        }, function () { return ''; });
    };
    var waitFor = function (check, timeout) {
        var t0 = Date.now();
        return new Promise(function (resolve) {
            var tick = function () {
                Promise.resolve(check()).then(function (ok) {
                    if (ok) { return resolve(true); }
                    if (Date.now() - t0 > timeout) { return resolve(false); }
                    setTimeout(tick, 300);
                }, function () {
                    if (Date.now() - t0 > timeout) { return resolve(false); }
                    setTimeout(tick, 300);
                });
            };
            tick();
        });
    };
    var openInPlace = function (name, bytes) {
        var r = DEF.replaceOpen;
        if (!r || !APP.appReady || !APP.docOpen || APP.dirty || DEF.mediaImport) { return Promise.resolve(false); }
        var post = function () {
            var copy = bytes.slice();
            postToApp({ type: DEF.craft + ':open', name: name, bytes: copy.buffer }, [copy.buffer]);
        };
        // Les versions qui arrivent pendant l'échange attendent leur tour (followPending)
        APP.docOpen = false;
        var steps;
        if (r.list) {
            steps = listDocs(r).then(function (before) {
                var old = before.map(function (d) { return d[r.key]; });
                if (!old.length) { throw new Error('NO_DOC'); }
                post();
                return waitFor(function () {
                    return listDocs(r).then(function (now) {
                        return now.some(function (d) { return old.indexOf(d[r.key]) === -1; });
                    });
                }, 20000).then(function (ok) {
                    if (!ok) { throw new Error('NEW_DOC_NOT_SEEN'); }
                    return old.reduce(function (pr, id) {
                        return pr.then(function () { return exec(r.close[0], withValue(r.close[1], id)); });
                    }, Promise.resolve());
                });
            });
        } else {
            // Sans liste : on attend que le document affiché change avant de fermer
            // l'ancien ; sinon on ne ferme rien (on rechargera, ce qui remet tout à plat).
            steps = fingerprint().then(function (before) {
                post();
                return waitFor(function () {
                    return fingerprint().then(function (now) { return now && now !== before; });
                }, 20000);
            }).then(function (changed) {
                if (!changed) { throw new Error('DOC_UNCHANGED'); }
                return (r.after || []).reduce(function (pr, c) {
                    return pr.then(function () { return exec(c[0], c[1]); });
                }, Promise.resolve());
            });
        }
        var done = function (ok) {
            APP.docOpen = true;
            APP.frameReplaces = (APP.frameReplaces || 0) + (ok ? 1 : 0);
            if (APP.followPending) { APP.followPending = false; setTimeout(showCurrent); }
            return ok;
        };
        return steps.then(function () { return done(true); }, function (e) {
            console.warn('CRAFT_OPEN_IN_PLACE', e);
            return done(false);
        });
    };

    // Attend que l'app ait vraiment un document ouvert (WordCraft n'en a aucun tant que
    // le fichier envoyé n'est pas lu) ; sans API d'inspection, on ne peut que patienter.
    var waitDocOpen = function () {
        var a = api();
        if (!a || typeof(a.docInspect) !== 'function') {
            return new Promise(function (r) { setTimeout(r, 800); });
        }
        var t0 = Date.now();
        return new Promise(function (resolve) {
            var check = function () {
                Promise.resolve(a.docInspect()).then(function () { resolve(); }, function () {
                    if (Date.now() - t0 > 15000) { return resolve(); }
                    setTimeout(check, 300);
                });
            };
            setTimeout(check, 200);
        });
    };

    // Valeur numérique d'une réponse de l'app (getvar CMDACTIVE : nombre, chaîne ou objet)
    var numberOf = function (r) {
        if (typeof(r) === 'number') { return r; }
        if (typeof(r) === 'string') { return Number(r) || 0; }
        if (r && typeof(r) === 'object') {
            var keys = ['value', 'CMDACTIVE', 'cmdactive', 'result'];
            for (var i = 0; i < keys.length; i++) {
                if (r[keys[i]] !== undefined) { return numberOf(r[keys[i]]); }
            }
        }
        return 0;
    };
    // Autosave ; si l'app signale une commande en cours (busyCheck, ex. un tracé dans
    // CADCraft), on attend qu'elle se termine plutôt que de l'interrompre.
    var autoSave = function () {
        if (!DEF.busyCheck) { return void requestSave(); }
        exec(DEF.busyCheck[0], DEF.busyCheck[1]).then(function (r) {
            if (numberOf(r) > 0 && APP.dirty) {
                APP.autoTimer = setTimeout(autoSave, AUTOSAVE_MS);
                return;
            }
            requestSave();
        }, function () { requestSave(); });
    };
    var scheduleAutosave = function () {
        clearTimeout(APP.autoTimer);
        if (!APP.dirty || !canSave() || !DEF.saveCmd) { return; }
        APP.autoTimer = setTimeout(autoSave, AUTOSAVE_MS);
    };
    var requestSave = function () {
        clearTimeout(APP.autoTimer);
        if (!APP.dirty || !canSave() || !APP.docOpen || !DEF.saveCmd) { return; }
        // Ni par-dessus le travail de qui a la main, ni par-dessus une version plus
        // récente que l'utilisateur n'a pas encore vue (bandeau « nouvelle version »)
        if (Pen && !Pen.mayAutosave()) { return; }
        if (APP.remotePending) { return; }
        // Une demande à la fois : le fichier rendu contiendra toutes les modifications
        // faites jusque-là ; les suivantes relanceront l'autosave (message dirty).
        if (APP.autoPending && Date.now() - APP.autoPending < 15000) { return; }
        APP.autoPending = Date.now();
        exec(DEF.saveCmd).catch(function (e) {
            APP.autoPending = 0;
            console.warn('CRAFT_AUTOSAVE', e);
        });
    };

    var onDirty = function (dirty) {
        APP.dirty = Boolean(dirty);
        if (APP.dirty && Pen) { Pen.localActivity(); }
        refreshStatus();
        scheduleAutosave();
    };

    // Un fichier rendu par l'app : nouvelle version, ou simple copie (export)
    var onAppSave = function (d) {
        if (!d || !d.bytes) { return; }
        var name = Apps.baseName(d.name) || APP.currentName || titleName();
        var ext = Apps.extOf(name);
        var bytes = new Uint8Array(d.bytes);
        var auto = Boolean(APP.autoPending);
        APP.autoPending = 0;
        if (APP.ignoreSaveName && name === APP.ignoreSaveName) {
            APP.ignoreSaveName = null; // copie rendue par afterOpen
            return;
        }
        if (DEF.stored.indexOf(ext) === -1) {
            // PDF, PNG, CSV… : une copie pour l'utilisateur, pas une version. Pour le
            // montage, les exports (vidéo, image, son) vont dans le Drive.
            if (DEF.mediaImport && common.isLoggedIn()) { return void exportToDrive(name, bytes); }
            download(bytes, name);
            return;
        }
        if (!canSave()) {
            download(bytes, name);
            UI.warn(framework.isReadOnly() ? t('readOnlySaved', [name]) : t('offlineSaved', [name]));
            return;
        }
        if (APP.firstVersionName && APP.firstVersionName === name) {
            APP.firstVersionName = null;
            loadFrame({ name: name, bytes: bytes }, function () { commit(name, bytes).then(runAfterFirst); });
            return;
        }
        commit(name, bytes, { auto: auto }).then(function (ok) {
            // Contrat craft-web-host : une app qui numérote ses enregistrements (id)
            // ne se considère enregistrée qu'à réception de <app>:saved.
            if (ok && d.id !== undefined) { postToApp({ type: DEF.craft + ':saved', id: d.id }); }
            if (ok) { syncAppFiles(); }
        });
    };

    var onAppFailed = function (err) {
        showLoading(false);
        showBanner(t('failed', [DEF.appLabel, String(err || '')]), [], 'error');
    };

    window.addEventListener('message', function (ev) {
        if (!$frame || ev.source !== $frame[0].contentWindow) { return; }
        if (ev.origin !== window.location.origin) { return; }
        var d = ev.data;
        if (!d || typeof(d.type) !== 'string') { return; }
        var i = d.type.indexOf(':');
        if (d.type.slice(0, i) !== DEF.craft) { return; }
        switch (d.type.slice(i + 1)) {
            case 'ready': return void onAppReady(d);
            case 'save': return void onAppSave(d);
            case 'dirty': return void onDirty(d.dirty);
            case 'failed': return void onAppFailed(d.error);
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') { requestSave(); }
    });
    window.addEventListener('pagehide', function () { requestSave(); });

    // ----------------------------------------------------- versions (blobs)

    var upload = function (name, bytes) {
        return new Promise(function (resolve, reject) {
            var blob = new Blob([bytes], { type: Apps.mime(Apps.extOf(name)) });
            blob.name = name;
            blob.linked = privateData.channel; // cycle de vie et droits hérités du pad
            APP.uploadReject = reject;
            APP.FM.handleFile(blob, {
                callback: function (data) {
                    APP.uploadReject = null;
                    if (!data || !data.url) { return void reject('UPLOAD_NO_URL'); }
                    resolve(data.url);
                }
            });
        });
    };

    var addLinkedCheckpoint = function (rtChannel, blobId) {
        linkedModule.execCommand('ADD_LINKED_DATA', {
            content: { type: 'checkpoints', data: { rtChannel: rtChannel, blob: blobId } }
        }, function (obj) {
            if (obj && obj.error) { console.error('CRAFT_LINKED', obj.error); }
        });
    };

    // Aligne la liste des blobs liés côté serveur sur content.hashes
    var syncLinkedDocs = function () {
        if (!canSave() || !APP.content) { return; }
        var hashes = APP.content.hashes || {};
        var list = [];
        Object.keys(hashes).map(Number).sort(function (a, b) { return a - b; })
            .slice(-MAX_VERSIONS).forEach(function (k) {
                var cp = hashes[k];
                var blob = cp && cp.file && Files.blobId(cp.file);
                if (!blob || !cp.rtChannel) { return; }
                list.push({ blob: blob, rtChannel: cp.rtChannel });
            });
        linkedModule.execCommand('CHECK_CURRENT_DOC', { expectedJSON: { checkpoints: list } }, function (obj) {
            if (obj && obj.error) { console.error('CRAFT_LINKED_CHECK', obj.error); }
        });
    };

    var doCommit = function (name, bytes, opts) {
        opts = opts || {};
        APP.committing = true;
        refreshStatus();
        return upload(name, bytes).then(function (href) {
            var c = APP.content = APP.content || emptyContent();
            c.hashes = c.hashes || {};
            var last = Files.lastCheckpoint(c);
            // Autosave qui suit de près une autre autosave de la même personne : elle
            // la remplace (l'ancien fichier est retiré des blobs liés au prochain
            // alignement, comme une version sortie de l'historique).
            var replace = Boolean(opts.auto && last && last.cp.auto && c.craft &&
                c.craft.savedBy === userName() && Date.now() - (c.craft.savedAt || 0) < COALESCE_MS);
            var idx = replace ? last.index : (last ? last.index : 0) + 1;
            var rtChannel = Hash.createChannelId();
            c.hashes[idx] = { file: href, rtChannel: rtChannel, version: Apps.CP_VERSION };
            if (opts.auto) { c.hashes[idx].auto = true; }
            var keys = Object.keys(c.hashes).map(Number).sort(function (a, b) { return a - b; });
            while (keys.length > MAX_VERSIONS) { delete c.hashes[keys.shift()]; }
            c.craft = $.extend({}, c.craft, {
                app: DEF.craft,
                v: 1,
                name: name,
                rev: idx,
                savedAt: Date.now(),
                savedBy: userName(),
                channel: privateData.channel
            });
            APP.loadedKey = href;
            APP.currentBytes = bytes;
            APP.currentName = name;
            framework.localChange();
            addLinkedCheckpoint(rtChannel, Files.blobId(href));
            hideBannerIf(['remote', 'ask']); // une nouvelle version rend ces bandeaux caducs
            // « Enregistré » seulement quand le serveur a validé la nouvelle référence :
            // fermer l'onglet avant ferait perdre le lien vers cette version.
            return new Promise(function (resolve) {
                var done = Util.once(resolve);
                setTimeout(done, 20000); // hors ligne : on n'attend pas indéfiniment
                framework._.cpNfInner.whenRealtimeSyncs(done);
            });
        });
    };

    // Enregistre une version ; les demandes rapprochées sont fusionnées (la plus
    // récente gagne). Résout true si CETTE demande a abouti.
    var commit = function (name, bytes, opts) {
        if (APP.committing) {
            if (APP.pendingCommit) { APP.pendingCommit.resolve(false); }
            return new Promise(function (resolve) {
                APP.pendingCommit = { name: name, bytes: bytes, opts: opts, resolve: resolve };
                refreshStatus();
            });
        }
        return doCommit(name, bytes, opts).then(function () {
            APP.committing = false;
            APP.remotePending = false; // ma version est désormais la plus récente
            refreshStatus();
            if (Pen) { Pen.afterSave(); }
            return true;
        }, function (err) {
            APP.committing = false;
            console.error('CRAFT_SAVE', err);
            setStatus('error');
            UI.warn(t('saveError', [String(err && err.message || err)]));
            return false;
        }).then(function (ok) {
            var next = APP.pendingCommit;
            APP.pendingCommit = null;
            if (next) { commit(next.name, next.bytes, next.opts).then(next.resolve); }
            return ok;
        });
    };

    // ------------------------------------------------------ affichage

    var b64ToU8 = function (b64) {
        var bin = atob(b64);
        var u8 = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) { u8[i] = bin.charCodeAt(i); }
        return u8;
    };

    // Le document affiché, au format natif, sans passer par un « enregistrement »
    // de l'app : GridCraft et DeckCraft n'acceptent pas de chemin dans le
    // navigateur (file.saveAs {path} échoue), mais rendent leurs octets.
    var nativeBytes = function () {
        return exec('file.saveBytes', { format: DEF.ext }).then(function (res) {
            var b64 = res && (res.base64 || res.data);
            if (!b64) { throw new Error('file.saveBytes : aucune donnée'); }
            return b64ToU8(b64);
        });
    };

    // Fait du document affiché la version 1 sous `name`, puis rouvre l'app sur ce
    // fichier nommé, pour que les Ctrl+S suivants rendent ce nom et ce format.
    var firstVersionFromApp = function (name) {
        if (DEF.firstVersion === 'saveAs') {
            // L'app accepte un chemin (WordCraft, CADCraft…) : le fichier revient par
            // <app>:save, où onAppSave le traite comme les autres (rouvrir puis enregistrer),
            // ce qui referme au passage la page « Fichier » que Save As laisse ouverte.
            APP.firstVersionName = name;
            return exec(DEF.saveAsCmd[0], withName(DEF.saveAsCmd[1], name));
        }
        if (DEF.firstVersion === 'saveBytes') {
            // Rouvrir d'abord, enregistrer ensuite : la version 1 n'apparaît qu'une
            // fois l'app définitive en place (rien ne se perd dans l'instance remplacée).
            return nativeBytes().then(function (bytes) {
                return new Promise(function (resolve) {
                    loadFrame({ name: name, bytes: bytes }, function () {
                        commit(name, bytes).then(runAfterFirst).then(resolve);
                    });
                });
            });
        }
        return Promise.reject('NO_FIRST_VERSION');
    };

    // Remplace $name dans les paramètres d'une commande
    var withName = function (params, name) {
        var out = {};
        Object.keys(params || {}).forEach(function (k) {
            out[k] = params[k] === '$name' ? name : params[k];
        });
        return out;
    };

    // Un document qui naît d'un fichier : invitation à en importer un, ou (firstVersion
    // « app ») à le créer dans l'app, dont le premier enregistrement devient la version 1
    var askForFile = function () {
        var label = DEF.label[I18n.lang(Messages._languageUsed)] || DEF.label.en;
        showBanner(DEF.firstVersion === 'app' ? t('newInApp', [DEF.appLabel]) : t('importNeeded', [label]), [{
            label: t('pickFromDrive'),
            primary: true,
            onClick: function () { pickFromDrive(); }
        }], 'info', 'ask');
    };

    // Ce qui doit suivre la création de la version 1 (ex. : la vidéo de départ)
    var runAfterFirst = function (ok) {
        var f = APP.afterFirstVersion;
        APP.afterFirstVersion = null;
        if (typeof(f) === 'function') { f(); }
        return ok;
    };

    // Document neuf : l'app crée un document vide et on en fait la version 1
    var createFirstVersion = function (then) {
        APP.afterFirstVersion = then || null;
        var name = titleName();
        APP.loadedKey = 'blank';
        APP.currentName = name;
        loadFrame(null, function () {
            if (!canSave()) { return; }
            if (DEF.firstVersion === 'import' || DEF.firstVersion === 'app') { return void askForFile(); }
            var p = Promise.resolve();
            if (DEF.newCmd) { p = exec(DEF.newCmd[0], DEF.newCmd[1] || {}); }
            p.then(function () {
                return firstVersionFromApp(name);
            }).catch(function (e) {
                console.error('CRAFT_FIRST_VERSION', e);
            });
        });
    };

    var openFile = function (href, name) {
        var token = ++APP.loadToken;
        // Une nouvelle version d'un document déjà affiché : l'app peut l'ouvrir sur place (#11)
        var inPlace = Boolean(DEF.replaceOpen) && APP.appReady && APP.docOpen && !APP.dirty &&
            Boolean(APP.loadedKey) && APP.loadedKey !== 'blank' && APP.loadedKey !== href;
        if (!inPlace) { showLoading(t('opening')); }
        return Files.fetch(href, { fileHost: privateData.fileHost || privateData.origin }).then(function (res) {
            if (token !== APP.loadToken) { return; }
            var fileName = Apps.baseName(name || res.name) || titleName();
            return (inPlace ? openInPlace(fileName, res.bytes) : Promise.resolve(false)).then(function (ok) {
                if (token !== APP.loadToken) { return; }
                APP.loadedKey = href;
                APP.currentBytes = res.bytes;
                APP.currentName = fileName;
                if (ok) {
                    showLoading(false);
                    refreshStatus();
                    runAfterOpen(fileName);
                } else {
                    loadFrame({ name: fileName, bytes: res.bytes });
                }
            });
        }).then(function () {
            if (APP.relinkCheck) {
                APP.relinkCheck = false;
                setTimeout(relinkIfNeeded, 1500);
            }
        }, function (err) {
            if (token !== APP.loadToken) { return; }
            console.error('CRAFT_OPEN', err);
            showLoading(false);
            showBanner(t('openError', [String(err)]), [], 'error');
        });
    };

    var isLegacy = function (c) {
        return c && !c.craft && c.hashes && Object.keys(c.hashes).length > 0;
    };

    // Affiche la dernière version du contenu courant si ce n'est pas déjà fait
    var showCurrent = function () {
        var c = APP.content;
        if (isLegacy(c)) {
            showLoading(false);
            showBanner(t('legacy'), [], 'error');
            return;
        }
        var last = Files.lastCheckpoint(c);
        if (!last) {
            if (APP.loadedKey === 'blank') { return; }
            if (canSave()) { return void createFirstVersion(); }
            APP.loadedKey = 'blank';
            loadFrame(null);
            showBanner(t('emptyReadOnly'), [], 'info');
            return;
        }
        if (last.cp.file === APP.loadedKey) { return; }
        var by = (c.craft && c.craft.savedBy) || '?';
        var at = fmtTime(c.craft && c.craft.savedAt);
        // Historique ou hors ligne : on montre la version demandée
        if (APP.dirty && !framework.isLocked()) {
            APP.remotePending = true;
            showBanner(t('remoteVersion', [by, at]), [{
                label: t('loadRemote'),
                primary: true,
                onClick: function () {
                    hideBanner();
                    APP.remotePending = false;
                    openFile(last.cp.file, c.craft && c.craft.name);
                }
            }], 'warning', 'remote');
            return;
        }
        APP.remotePending = false;
        if (APP.loadedKey && APP.loadedKey !== 'blank') {
            if (!APP.docOpen) { APP.followPending = true; return; }
            var wait = (APP.lastFollowLoad || 0) + (DEF.replaceOpen ? FOLLOW_IN_PLACE_MS : FOLLOW_MIN_MS) - Date.now();
            if (wait > 0) {
                clearTimeout(APP.followTimer);
                APP.followTimer = setTimeout(showCurrent, wait);
                return;
            }
            APP.lastFollowLoad = Date.now();
        }
        openFile(last.cp.file, c.craft && c.craft.name);
    };

    // Copie depuis un modèle, un autre pad ou un changement de mot de passe :
    // le fichier doit être lié à CE pad pour vivre aussi longtemps que lui.
    var relinkIfNeeded = function () {
        var c = APP.content;
        if (!c || !c.craft || !c.craft.channel || !canSave()) { return; }
        if (c.craft.channel === privateData.channel) { return; }
        if (!APP.currentBytes || !APP.currentName) { return; }
        commit(APP.currentName, APP.currentBytes);
    };

    // Ouvre un fichier venu d'ailleurs (import, fichier du Drive, modèle)
    var adoptFile = function (name, bytes, ref) {
        name = sanitize(Apps.baseName(name)) || titleName();
        var ext = Apps.extOf(name);
        if (DEF.stored.indexOf(ext) !== -1) {
            return commit(name, bytes).then(function () {
                loadFrame({ name: name, bytes: bytes });
            });
        }
        if (DEF.mediaImport) {
            // Un média rejoint le projet ; venu de l'ordinateur, il est d'abord déposé
            // dans le Drive pour que le projet garde une référence durable.
            var r = ref ? Promise.resolve(ref) : uploadToDrive(name, bytes).then(function (href) {
                return { href: href, name: name };
            });
            return r.then(function (res) {
                return addMedia($.extend({ name: name }, res), bytes);
            }, function (err) {
                UI.warn(t('saveError', [String(err)]));
            });
        }
        // Format importé seulement (.doc, .ods, .ppt…) : l'app le convertit,
        // la première version sera son enregistrement au format natif.
        var target = name.replace(/\.[^.]+$/, '') + '.' + DEF.ext;
        APP.loadedKey = 'import:' + name;
        APP.currentName = target;
        loadFrame({ name: name, bytes: bytes }, function () {
            setTimeout(function () {
                firstVersionFromApp(target).catch(function (e) {
                    console.error('CRAFT_IMPORT_CONVERT', e);
                    showBanner(t('convertManual', [DEF.ext]), [], 'warning');
                });
            }, 1500);
        });
        return Promise.resolve();
    };

    // -------------------------------------------------- médias (montage)
    // Le pad ne copie pas les médias : il garde des références aux fichiers du Drive
    // (lien + clé), déchiffrés dans le navigateur à chaque ouverture.
    var MEDIA_MAX = 512 * 1024 * 1024; // limite d'ouverture du pont hôte de FilmCraft
    var mediaList = function () {
        return (APP.content && APP.content.craft && APP.content.craft.media) || [];
    };
    // Nom stable d'un média dans l'app : son nom d'abord (lisible dans le panneau Projet),
    // puis 8 caractères de son blob pour distinguer deux fichiers homonymes
    var mediaKey = function (ref) {
        var id = String(Files.blobId(ref.href, ref.password) || '').slice(0, 8);
        var name = String(Apps.baseName(ref.name) || 'media').replace(/[^A-Za-z0-9._-]+/g, '_');
        var ext = Apps.extOf(name);
        var base = ext ? name.slice(0, -(ext.length + 1)) : name;
        return base + '-' + id + (ext ? '.' + ext : '');
    };
    var mediaBytes = function (m) {
        if (APP.mediaCache[m.key]) { return Promise.resolve(APP.mediaCache[m.key]); }
        return Files.fetch(m.href, {
            password: m.password,
            fileHost: privateData.fileHost || privateData.origin
        }).then(function (res) {
            APP.mediaCache[m.key] = res.bytes;
            return res.bytes;
        });
    };
    var sendMedia = function (list) {
        var missing = [];
        var p = Promise.resolve();
        list.forEach(function (m, i) {
            p = p.then(function () {
                showLoading(t('loadingMedia', [i + 1, list.length]));
                return mediaBytes(m).then(function (bytes) {
                    var copy = bytes.slice();
                    postToApp({ type: DEF.craft + ':open', name: m.key, bytes: copy.buffer }, [copy.buffer]);
                }, function (err) {
                    console.error('CRAFT_MEDIA', m.name, err);
                    missing.push(m.name);
                });
            });
        });
        return p.then(function () {
            // L'import est asynchrone : envoyer le projet avant la fin le ferait importer
            // les médias une seconde fois (doublons). On attend qu'ils soient tous là.
            return waitForImports(list.length - missing.length);
        }).then(function () {
            if (missing.length) { showBanner(t('mediaMissing', [missing.join(', ')]), [], 'warning'); }
        });
    };
    var countItems = function (node) {
        var n = 0;
        ((node && node.children) || []).forEach(function (c) {
            n += c.children ? countItems(c) : 1;
        });
        return n;
    };
    var waitForImports = function (expected) {
        if (expected <= 0) { return Promise.resolve(); }
        var t0 = Date.now();
        return new Promise(function (resolve) {
            var check = function () {
                exec('project.inspect').then(function (p) {
                    if (countItems(p && p.root) >= expected || Date.now() - t0 > 120000) { return resolve(); }
                    setTimeout(check, 300);
                }, function () {
                    if (Date.now() - t0 > 120000) { return resolve(); }
                    setTimeout(check, 300);
                });
            };
            check();
        });
    };
    var addMedia = function (ref, bytes) {
        if (!canSave() || !ref || !ref.href) { return Promise.resolve(false); }
        var key = mediaKey(ref);
        var list = mediaList();
        if (list.some(function (m) { return m.key === key; })) {
            UI.log(t('mediaAlready', [ref.name]));
            return Promise.resolve(false);
        }
        showLoading(t('opening'));
        var get = bytes ? Promise.resolve(bytes) : mediaBytes({ key: key, href: ref.href, password: ref.password });
        return get.then(function (b) {
            showLoading(false);
            if (b.length > MEDIA_MAX) {
                UI.warn(t('mediaTooBig', [ref.name]));
                return false;
            }
            APP.mediaCache[key] = b;
            var copy = b.slice();
            postToApp({ type: DEF.craft + ':open', name: key, bytes: copy.buffer }, [copy.buffer]);
            addMediaRef($.extend({}, ref, { key: key }));
            hideBannerIf(['empty']);
            UI.log(t('mediaAdded', [ref.name]));
            return true;
        }, function (err) {
            showLoading(false);
            UI.warn(t('openError', [String(err)]));
            return false;
        });
    };
    // Attend que le serveur ait validé le contenu du pad (comme pour une version)
    var whenSynced = function () {
        APP.mediaSyncing = (APP.mediaSyncing || 0) + 1;
        refreshStatus();
        return new Promise(function (resolve) {
            var done = Util.once(function () {
                APP.mediaSyncing--;
                refreshStatus();
                resolve();
            });
            setTimeout(done, 20000);
            framework._.cpNfInner.whenRealtimeSyncs(done);
        });
    };

    var addMediaRef = function (ref) {
        var c = APP.content = APP.content || emptyContent();
        c.craft = $.extend({}, c.craft, {
            media: mediaList().concat([{
                key: ref.key,
                href: ref.href,
                password: ref.password || undefined,
                name: ref.name,
                fileType: ref.fileType || undefined
            }])
        });
        framework.localChange();
        return whenSynced();
    };

    // Un média arrivé dans l'app par un autre chemin (glisser-déposer depuis l'ordinateur,
    // import de l'app) n'existe que dans sa mémoire : on le recopie dans le Drive et on le
    // référence, sinon il manquerait à la prochaine ouverture.
    var syncAppFiles = function () {
        var a = api();
        if (!DEF.mediaImport || APP.syncing || !a || typeof(a.files) !== 'function' ||
                typeof(a.readFile) !== 'function' || !common.isLoggedIn() || !canSave()) {
            return Promise.resolve();
        }
        var known = {};
        mediaList().forEach(function (m) { known[m.key] = true; });
        var fresh = [];
        try {
            fresh = (a.files() || []).filter(function (f) {
                return f && /^\/files\/[^/]+$/.test(f.path) && !known[f.path.slice(7)];
            });
        } catch (e) { return Promise.resolve(); }
        if (!fresh.length) { return Promise.resolve(); }
        APP.syncing = true;
        UI.log(t('copyingLocal', [fresh.length]));
        return fresh.reduce(function (p, f) {
            return p.then(function () {
                var key = f.path.slice(7);
                return Promise.resolve(a.readFile(f.path)).then(function (data) {
                    var u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
                    return uploadToDrive(key, u8).then(function (href) {
                        APP.mediaCache[key] = u8;
                        addMediaRef({ key: key, href: href, name: key, fileType: Apps.mime(Apps.extOf(key)) });
                    });
                }).catch(function (err) { console.error('CRAFT_SYNC_FILES', f.path, err); });
            });
        }, Promise.resolve()).then(function () {
            APP.syncing = false;
            UI.log(t('copiedLocal'));
        });
    };

    var pickMedia = function () {
        if (!canSave()) { return; }
        common.openFilePicker({
            types: ['file'],
            where: ['root'],
            filter: { fileType: ['video/', 'audio/', 'image/'] }
        }, function (data) {
            if (!data || data.type !== 'file' || !data.href) { return; }
            addMedia({ href: data.href, password: data.password, name: data.name, fileType: data.fileType });
        });
    };

    // Dépôt d'un fichier dans le Drive de l'utilisateur (un vrai fichier du Drive,
    // pas un blob lié au pad) : médias venus de l'ordinateur, exports du montage
    var uploadToDrive = function (name, bytes) {
        return new Promise(function (resolve, reject) {
            if (!APP.FMDrive) {
                APP.FMDrive = common.createFileManager({
                    noHandlers: true,
                    body: $('body'),
                    onUploaded: function (ev, data) {
                        if (ev && typeof(ev.callback) === 'function') { ev.callback(data); }
                    },
                    onError: function (err) {
                        var r = APP.driveReject;
                        APP.driveReject = null;
                        if (typeof(r) === 'function') { r(err || 'UPLOAD_ERROR'); }
                    }
                });
            }
            var blob = new Blob([bytes], { type: Apps.mime(Apps.extOf(name)) });
            blob.name = name;
            APP.driveReject = reject;
            APP.FMDrive.handleFile(blob, {
                callback: function (data) {
                    APP.driveReject = null;
                    if (data && data.url) { resolve(data.url); } else { reject('UPLOAD_NO_URL'); }
                }
            }, { name: name, owned: true });
        });
    };
    var exportToDrive = function (name, bytes) {
        setStatus('saving');
        UI.log(t('exporting', [name]));
        uploadToDrive(name, bytes).then(function (href) {
            APP.lastExport = { name: name, href: href };
            refreshStatus();
            UI.log(t('exported', [name]));
        }, function (err) {
            console.error('CRAFT_EXPORT_DRIVE', err);
            refreshStatus();
            UI.warn(t('exportError', [name]));
            download(bytes, name);
        });
    };

    // Un fichier du Drive (déchiffré dans le navigateur) devient le document
    var pickFromDrive = function () {
        if (!canSave()) { return; }
        var mimes = DEF.imports.map(function (e) { return Apps.mime(e); });
        var cfg = { types: ['file'], where: ['root'] };
        // Filtre par type seulement si tous les formats acceptés ont un type connu
        if (mimes.indexOf('application/octet-stream') === -1) { cfg.filter = { fileType: mimes }; }
        common.openFilePicker(cfg, function (data) {
            if (!data || data.type !== 'file' || !data.href) { return; }
            hideBanner();
            showLoading(t('opening'));
            Files.fetch(data.href, {
                password: data.password,
                fileHost: privateData.fileHost || privateData.origin
            }).then(function (res) {
                return adoptFile(data.name || res.name, res.bytes, {
                    href: data.href, password: data.password, name: data.name || res.name
                });
            }).catch(function (err) {
                console.error('CRAFT_PICK', err);
                showLoading(false);
                UI.warn(t('openError', [String(err)]));
            });
        });
    };

    // ---------------------------------------------------------- démarrage

    var onFrameworkReady = function (fw) {
        framework = fw;
        APP.framework = fw; // pour le débogage et les tests
        APP.adoptFile = function (name, bytes) { return adoptFile(name, bytes); };
        APP.addMedia = function (ref) { return addMedia(ref); };
        common = fw._.sfCommon;
        metadataMgr = fw._.cpNfInner.metadataMgr;
        privateData = metadataMgr.getPrivateData();
        linkedModule = common.makeUniversal('linked-doc');

        APP.FM = common.createFileManager({
            noHandlers: true,
            noStore: true,
            body: $('body'),
            onUploaded: function (ev, data) {
                if (ev && typeof(ev.callback) === 'function') { ev.callback(data); }
            },
            onError: function (err) {
                console.error('CRAFT_UPLOAD', err);
                var reject = APP.uploadReject;
                APP.uploadReject = null;
                if (typeof(reject) === 'function') { reject(err || 'UPLOAD_ERROR'); }
            }
        });

        // Modèle choisi à la création (le serveur nous passe son contenu)
        common.getSframeChannel().on('EV_OO_TEMPLATE', function (data) {
            APP.template = data;
        });

        // L'état du fichier prend la place de « Enregistré » de CryptPad, sous le titre
        $status = $(h('span.cp-app-craft-status', { 'aria-live': 'polite' }));
        var $title = fw._.toolbar.title;
        if ($title && $title.length) { $title.append($status); $title.addClass('cp-app-craft-has-status'); }
        else { fw._.toolbar.$bottomL.append($status); }
        common.getSframeChannel().on('EV_CRAFT_SAVE_NOW', function () { requestSave(); });

        // Présence et prise de main (#2, #3)
        $presence = $(h('span.cp-app-craft-presence'));
        if ($title && $title.length) { $title.append($presence); }
        Pen = Presence.create({
            framework: fw,
            metadataMgr: metadataMgr,
            hasUnsaved: hasUnsaved,
            upToDate: upToDate,
            isReadOnly: function () { return fw.isReadOnly(); },
            requestSave: requestSave,
            onChange: renderPen
        });
        APP.pen = Pen; // pour les tests

        fw.onContentUpdate(function (newContent) {
            APP.content = clone(newContent);
            delete APP.content.metadata;
            refreshStatus();
            // Le premier contenu arrive avant que le pad soit prêt : onReady s'en charge
            if (APP.started) { showCurrent(); }
        });

        fw.setContentGetter(function () {
            return clone(APP.content || emptyContent());
        });

        fw.onDefaultContentNeeded(function () {
            APP.content = emptyContent();
        });

        fw.onEditableChange(function () {
            refreshStatus();
            scheduleAutosave();
        });

        fw.setFileExporter(function () {
            return '.' + (Apps.extOf(APP.currentName) || DEF.ext);
        }, function (cb) {
            if (!APP.currentBytes) { return void UI.warn(t('nothingToExport')); }
            if (APP.dirty) { UI.warn(t('exportDirty')); }
            cb(new Blob([APP.currentBytes], { type: Apps.mime(Apps.extOf(APP.currentName)) }));
        }, true);

        fw.setFileImporter({
            accept: DEF.imports.map(function (e) { return '.' + e; }),
            binary: DEF.imports
        }, function (data, file, cb) {
            var bytes = new Uint8Array(data);
            adoptFile(file && file.name, bytes).then(function () {
                cb(clone(APP.content));
            });
        }, true);

        fw.onReady(function (newPad) {
            APP.started = true;
            privateData = metadataMgr.getPrivateData();
            if (newPad && canSave()) {
                var fromFile = privateData.fromFileData;
                var tpl = APP.template;
                if (tpl && tpl.content) {
                    var last = Files.lastCheckpoint(tpl.content);
                    if (last) {
                        var tplName = (tpl.content.craft && tpl.content.craft.name) || titleName();
                        Files.fetch(last.cp.file).then(function (res) {
                            adoptFile(titleName(Apps.extOf(tplName)), res.bytes);
                        }, function () { createFirstVersion(); });
                        return;
                    }
                }
                if (fromFile && fromFile.href && DEF.mediaImport &&
                        DEF.stored.indexOf(Apps.extOf(fromFile.title)) === -1) {
                    // « Ouvrir dans Montage vidéo » sur une vidéo : projet neuf qui la contient
                    createFirstVersion(function () {
                        addMedia({ href: fromFile.href, password: fromFile.password,
                            name: fromFile.title, fileType: fromFile.fileType });
                    });
                    return;
                }
                if (fromFile && fromFile.href) {
                    Files.fetch(fromFile.href, {
                        password: fromFile.password,
                        fileHost: privateData.fileHost || privateData.origin
                    }).then(function (res) {
                        adoptFile(fromFile.title || res.name, res.bytes,
                            { href: fromFile.href, password: fromFile.password, name: fromFile.title });
                    }, function (err) {
                        console.error('CRAFT_FROM_FILE', err);
                        createFirstVersion();
                    });
                    return;
                }
                createFirstVersion();
                return;
            }
            // Après l'ouverture, relie le fichier à ce pad s'il vient d'un autre
            APP.relinkCheck = true;
            showCurrent();
            syncLinkedDocs();
        });

        var $pick = common.createButton('', true, {
            icon: 'drive',
            text: t(DEF.mediaImport ? 'addMedia' : 'pickFromDrive'),
            name: 'craftpick',
            hiddenReadOnly: true
        }, DEF.mediaImport ? pickMedia : pickFromDrive);
        fw._.toolbar.$drawer.append(UIElements.getEntryFromButton($pick));
        if (DEF.mediaImport) {
            // Bouton visible : c'est par là qu'on cherche ses fichiers, pas dans FilmCraft
            fw._.toolbar.$bottomL.append(common.createButton('', true, {
                icon: 'add',
                text: t('addMedia'),
                name: 'craftmedia',
                drawer: false,
                hiddenReadOnly: true
            }, pickMedia));
        }

        fw.start();
    };

    // DOM de l'éditeur, à la place de celui d'OnlyOffice
    $('#cp-app-oo-container').remove();
    $('body').addClass('cp-app-craft');
    // Le conteneur (rangée) reçoit aussi les panneaux de CryptPad (discussion, liste des
    // participants), insérés devant l'éditeur comme dans #cp-app-oo-container (#8)
    var editor = h('div#cp-app-craft-editor', [ h('div#cp-app-craft-main', [
        h('div#cp-app-craft-pen', { role: 'status', 'aria-live': 'polite' }),
        h('div#cp-app-craft-banner', { role: 'status' }),
        h('div.cp-app-craft-stage', [
            h('iframe#cp-app-craft-frame', {
                title: DEF.appLabel,
                allow: 'fullscreen; clipboard-write',
                allowfullscreen: 'true'
            }),
            h('div#cp-app-craft-lock', { tabindex: '-1', 'aria-hidden': 'true' }),
            h('div#cp-app-craft-loading', [
                h('span.cp-app-craft-spinner'),
                h('span.cp-app-craft-loading-text')
            ])
        ])
    ]) ]);
    $('body').append(editor);
    $frame = $('#cp-app-craft-frame');
    $loading = $('#cp-app-craft-loading');
    $banner = $('#cp-app-craft-banner');
    hideBanner();

    Framework.create({
        toolbarContainer: '#cp-toolbar',
        contentContainer: '#cp-app-craft-editor',
        skipLink: '#cp-app-craft-frame'
    }, onFrameworkReady);
});
