// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
// SPDX-License-Identifier: AGPL-3.0-or-later
// Instance de test jetable : deux origines sur localhost (contexte sécurisé
// sans HTTPS), le navigateur de test partage l'espace réseau du conteneur.
module.exports = {
    public: {
        origin: 'http://localhost:3000',
        sandboxOrigin: 'http://localhost:3001',
        httpHost: '127.0.0.1',
        httpPort: 3000,
        httpSafePort: 3001,
        externalWebsocketURL: undefined,
        fileHost: undefined,
        httpServerId: '',
    },
    front: [ { host: '127.0.0.1', port: 3010 } ],
    core: [ { host: '127.0.0.1', port: 3020 } ],
    storage: [ { host: '127.0.0.1', port: 3030, wsPort: 3040 } ],
};
