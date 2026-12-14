// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
// SPDX-License-Identifier: AGPL-3.0-or-later
// Instance de test jetable (aucune donnée réelle, aucun secret).
module.exports = {
    adminKeys: [],
    // Active Document, Tableur et Présentation (version attendue par le client)
    onlyOffice: { availableVersions: ['v9'] },
    // Aucun appel vers accounts.cryptpad.fr (l'instance de test n'a de toute façon pas de réseau)
    blockDailyCheck: true,
    // Pas de fenêtre de don : elle intercepte la souris et le clavier des tests
    removeDonateButton: true,
    maxUploadSize: 100 * 1024 * 1024,
    filePath: './datastore/',
    archivePath: './data/archive',
    pinPath: './data/pins',
    taskPath: './data/tasks',
    blockPath: './block',
    blobPath: './blob',
    blobStagingPath: './data/blobstage',
    decreePath: './data/decrees',
    logPath: './data/logs',
    logToStdout: true,
    logLevel: 'info',
    logFeedback: false,
    verbose: false,
    installMethod: 'docker',
};
