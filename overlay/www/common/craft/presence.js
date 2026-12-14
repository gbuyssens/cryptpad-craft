// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Présence et prise de main (issues #2 et #3).
//
// Les apps Craft n'ont pas de coédition en temps réel : deux personnes qui
// modifient en même temps produisent deux fichiers, et le dernier enregistré
// l'emporte. On l'évite en ne laissant modifier qu'une personne à la fois :
//
//   - chaque participant publie son état sur le canal « curseur » de CryptPad
//     (éphémère, chiffré, jamais écrit dans le document) : modifie-t-il, a-t-il
//     la main, la demande-t-il ;
//   - la main revient à la première personne qui modifie alors que personne ne
//     l'a ; à égalité, la plus ancienne prise l'emporte (puis l'identifiant) ;
//   - les autres suivent en direct (chaque enregistrement automatique leur
//     arrive) et peuvent demander la main ;
//   - la main se libère quand son détenteur n'a plus rien à enregistrer depuis
//     PEN_IDLE_MS, quand quelqu'un la demande (après enregistrement), ou quand il
//     quitte le document.
define([], function () {
    var PEN_IDLE_MS = 60 * 1000;     // libération après ce délai sans modification (le temps
                                     // de réfléchir ; une demande, elle, est servie aussitôt)
    var PEER_STALE_MS = 45 * 1000;   // un pair silencieux depuis ce délai est parti
    var HEARTBEAT_MS = 15 * 1000;    // republication de l'état (nouveaux arrivants)
    var TICK_MS = 2 * 1000;
    var RESERVE_MS = 60 * 1000;      // une main demandée reste réservée au demandeur ce délai
                                     // (le temps de charger la dernière version), puis se libère

    var create = function (opts) {
        // opts : { framework, metadataMgr, hasUnsaved(), upToDate(), isReadOnly(),
        //          requestSave(), onChange(state) }
        var fw = opts.framework;
        var peers = {};          // id netflux -> état publié
        var mine = false;        // ai-je la main ?
        var since = 0;           // depuis quand
        var lastActivity = 0;    // dernière modification ou dernier enregistrement local
        var requestAt = 0;       // ma demande de main en cours (horodatage)
        var handledRequests = {};// demandes reçues déjà traitées (id -> horodatage)
        var releaseAfterSave = false;
        var requester = null;    // nom de qui m'a demandé la main
        var lastHolder = null;   // détenteur précédent (pour signaler un passage de main)
        var lastNotice = null;   // message ponctuel à afficher
        var reservedSeen = {};   // demande (id:horodatage) -> depuis quand elle attend une main libre

        var now = function () { return Date.now(); };
        var myId = function () { return opts.metadataMgr.getNetfluxId(); };

        var publish = function () {
            try { fw.updateCursor(); } catch (e) { console.error('CRAFT_PRESENCE', e); }
        };

        // État publié sur le canal curseur
        var getState = function () {
            return { craft: {
                editing: Boolean(opts.hasUnsaved()),
                pen: mine,
                since: since,
                request: requestAt,
                ts: now()
            } };
        };

        var alive = function () {
            var t = now();
            var list = [];
            Object.keys(peers).forEach(function (id) {
                if (id === myId()) { return; }
                if (t - peers[id].seen > PEER_STALE_MS) { delete peers[id]; return; }
                list.push(peers[id]);
            });
            return list;
        };

        // Le pair qui a la main (hors moi), selon la règle d'antériorité
        var otherHolder = function () {
            var best = null;
            alive().forEach(function (p) {
                if (!p.pen) { return; }
                if (!best || p.since < best.since || (p.since === best.since && p.id < best.id)) { best = p; }
            });
            return best;
        };
        // Ma prise est-elle antérieure à celle de ce pair ?
        var beats = function (p) {
            return since < p.since || (since === p.since && myId() < p.id);
        };

        // Main libre et demandée : elle est réservée à la plus ancienne demande en cours
        // (issue #7 : sans cela, l'ancien détenteur la reprenait à la frappe suivante,
        // pendant que le demandeur chargeait la dernière version)
        var reservation = function () {
            if (mine || otherHolder()) { return null; }
            var t = now();
            var cands = alive().filter(function (p) { return p.request && !p.pen; })
                .map(function (p) { return { id: p.id, name: p.name, at: p.request }; });
            if (requestAt) { cands.push({ id: myId(), name: null, at: requestAt, me: true }); }
            cands = cands.filter(function (c) {
                var k = c.id + ':' + c.at;
                if (!reservedSeen[k]) { reservedSeen[k] = t; }
                return t - reservedSeen[k] < RESERVE_MS;
            });
            cands.sort(function (a, b) { return (a.at - b.at) || (a.id < b.id ? -1 : 1); });
            return cands[0] || null;
        };

        var take = function () {
            mine = true;
            since = now();
            lastActivity = since;
            requestAt = 0;
            releaseAfterSave = false;
            publish();
        };
        var release = function () {
            if (!mine) { return; }
            mine = false;
            since = 0;
            releaseAfterSave = false;
            requester = null;
            publish();
        };

        var state = function () {
            var holder = otherHolder();
            var res = holder ? null : reservation();
            var passingTo = res && !res.me ? res : null;
            var yielding = mine && releaseAfterSave;
            var editors = alive().filter(function (p) { return p.editing || p.pen; });
            return {
                mine: mine,
                holder: holder || passingTo,     // { name, ... } ou null
                passing: Boolean(passingTo),     // la main passe à quelqu'un qui l'a demandée
                yielding: yielding,              // on m'a demandé la main : je la cède
                reservedForMe: Boolean(res && res.me),
                locked: (Boolean(holder) || Boolean(passingTo) || yielding) && !opts.isReadOnly(),
                asked: Boolean(requestAt),
                requester: requester,
                editors: editors,
                notice: lastNotice
            };
        };
        var changed = function () {
            var s = state();
            lastNotice = null;
            opts.onChange(s);
        };

        var evaluate = function () {
            if (opts.isReadOnly()) { return changed(); }
            var holder = otherHolder();
            // Deux prises simultanées : la plus ancienne garde la main
            if (mine && holder && !beats(holder)) {
                mine = false;
                since = 0;
                lastNotice = { key: 'penConflict', name: holder.name };
                publish();
            }
            // Demandes reçues alors que j'ai la main
            if (mine) {
                alive().forEach(function (p) {
                    if (!p.request || handledRequests[p.id] === p.request) { return; }
                    handledRequests[p.id] = p.request;
                    requester = p.name;
                    releaseAfterSave = true;
                    if (opts.hasUnsaved()) { opts.requestSave(); }
                });
                if (releaseAfterSave && !opts.hasUnsaved()) { release(); }
                else if (!opts.hasUnsaved() && now() - lastActivity > PEN_IDLE_MS) { release(); }
            }
            // Main libre : elle revient d'abord à la demande en cours la plus ancienne,
            // une fois la dernière version chargée (sinon on modifierait une version
            // périmée) ; sans demande, à qui a des modifications restées en attente
            // (prise simultanée perdue)
            holder = otherHolder();
            if (!mine && !holder) {
                var res = reservation();
                if (res && res.me) {
                    if (opts.upToDate()) { take(); }
                } else if (!res && opts.hasUnsaved()) {
                    take();
                }
            }
            // Passage de main à signaler
            var name = holder ? holder.name : null;
            if (name && lastHolder && name !== lastHolder) { lastNotice = lastNotice || { key: 'penTaken', name: name }; }
            lastHolder = name;
            changed();
        };

        // Message d'un pair sur le canal curseur
        var onCursor = function (data) {
            if (!data) { return; }
            if (data.reset) { peers = {}; return void evaluate(); }
            if (data.leave) { delete peers[data.id]; return void evaluate(); }
            var cur = data.cursor || {};
            var c = cur.craft;
            if (!c || !data.id || data.id === myId()) { return; }
            peers[data.id] = {
                id: data.id,
                name: cur.name || '?',
                color: cur.color || null,
                editing: Boolean(c.editing),
                pen: Boolean(c.pen),
                since: Number(c.since) || 0,
                request: Number(c.request) || 0,
                seen: now()
            };
            evaluate();
        };

        fw.setCursorGetter(getState);
        fw.onCursorUpdate(onCursor);
        setInterval(publish, HEARTBEAT_MS);
        setInterval(evaluate, TICK_MS);

        return {
            state: state,
            // État interne, pour les tests et le débogage
            debug: function () {
                return { me: myId(), mine: mine, since: since, idle: now() - lastActivity,
                         releaseAfterSave: releaseAfterSave, requestAt: requestAt,
                         peers: Object.keys(peers).map(function (id) {
                             var p = peers[id];
                             return { id: id.slice(0, 6), pen: p.pen, since: p.since, editing: p.editing,
                                      request: p.request, age: now() - p.seen };
                         }) };
            },
            refresh: evaluate,
            publish: publish,
            // Une modification locale : je prends la main si elle est libre
            // (renvoie false si quelqu'un d'autre l'a)
            localActivity: function () {
                if (opts.isReadOnly()) { return true; }
                lastActivity = now();
                if (mine) { publish(); return true; }
                var holder = otherHolder();
                if (holder) { evaluate(); return false; }
                var res = reservation();
                if (res && (!res.me || !opts.upToDate())) { evaluate(); return false; }
                take();
                evaluate();
                return true;
            },
            // Un enregistrement vient d'aboutir
            afterSave: function () {
                lastActivity = now();
                if (releaseAfterSave && !opts.hasUnsaved()) { release(); }
                publish();
                evaluate();
            },
            // Puis-je enregistrer sans écraser le travail d'un autre ?
            mayAutosave: function () {
                return !otherHolder();
            },
            ask: function () {
                requestAt = now();
                publish();
                evaluate();
            }
        };
    };

    return { create: create };
});
