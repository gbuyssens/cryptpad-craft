// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Lecture d'un fichier chiffré de CryptPad (une version de document, ou un
// fichier déposé dans le Drive) : téléchargement du blob puis déchiffrement
// local avec la clé portée par le lien. Le serveur ne voit jamais le clair.
define([
    '/common/common-hash.js',
    '/common/common-util.js',
    '/file/file-crypto.js',
    '/api/config',
], function (Hash, Util, FileCrypto, ApiConfig) {
    var Files = {};

    var toU8 = function (content) {
        if (content instanceof Uint8Array) { return Promise.resolve(content); }
        if (content && typeof(content.arrayBuffer) === 'function') {
            return content.arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
        }
        return Promise.reject('EINVAL_CONTENT');
    };

    // Identifiant du blob (48 caractères hexadécimaux) d'un lien de fichier
    Files.blobId = function (href, password) {
        var parsed = Hash.parsePadUrl(href);
        var secret = Hash.getSecrets('file', parsed.hash, password);
        return secret && secret.channel;
    };

    // opts : { password, fileHost, cache, progress }
    // Résout { bytes: Uint8Array, name: string|undefined }
    Files.fetch = function (href, opts) {
        opts = opts || {};
        return new Promise(function (resolve, reject) {
            var parsed = Hash.parsePadUrl(href);
            var secret = Hash.getSecrets('file', parsed.hash, opts.password);
            if (!secret || !secret.channel || !secret.keys || !secret.keys.cryptKey) {
                return void reject('EINVAL_HREF');
            }
            var host = opts.fileHost || ApiConfig.fileHost || window.location.origin;
            var src = host + Hash.getBlobPathFromHex(secret.channel);
            Util.fetch(src, function (err, u8) {
                if (err) { return void reject(err); }
                FileCrypto.decrypt(u8, secret.keys.cryptKey, function (err, res) {
                    if (err) { return void reject(err); }
                    if (!res || !res.content) { return void reject('EEMPTY'); }
                    toU8(res.content).then(function (bytes) {
                        resolve({ bytes: bytes, name: res.metadata && res.metadata.name });
                    }, reject);
                });
            }, opts.progress, opts.cache);
        });
    };

    // Dernière version d'un contenu au format OnlyOffice/Craft (content.hashes)
    Files.lastCheckpoint = function (content) {
        var hashes = (content && content.hashes) || {};
        var keys = Object.keys(hashes).map(Number).filter(function (n) {
            return !isNaN(n) && hashes[n] && hashes[n].file;
        }).sort(function (a, b) { return a - b; });
        if (!keys.length) { return null; }
        var idx = keys[keys.length - 1];
        return { index: idx, cp: hashes[idx] };
    };

    return Files;
});
