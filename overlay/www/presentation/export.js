// SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Remplace l'export OnlyOffice (x2t) : la dernière version est déjà un fichier
// bureautique, il suffit de la déchiffrer.
define(['/common/craft/export.js'], function (Export) {
    return Export.make('presentation');
});
