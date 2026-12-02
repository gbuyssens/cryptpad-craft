#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 cryptpad-craft contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Déclare dans CryptPad les apps Craft de craft/types.json.
//
//   node register-types.js /cryptpad types.json
//
// Pour chaque type :
//   - www/common/craft/types.js : la table lue par l'intégration (navigateur) ;
// et pour chaque type absent de CryptPad (builtin: false) :
//   - www/<type>/{index,inner}.html (copies de celles de Document, déjà branchées
//     sur l'intégration), export.js et trim-history.js ;
//   - application_config_internal.js : type proposé, réservé aux comptes
//     (l'enregistrement dépose des fichiers), icône ;
//   - common-icons.js : l'icône Lucide ; traductions : le libellé (en, fr) ;
//   - pad-types.js et sframe-common-outer.js : le type est traité comme ceux
//     d'OnlyOffice (même stockage : changement de mot de passe, modèles,
//     « ouvrir avec » depuis un fichier du Drive).
// Toute ligne attendue introuvable fait échouer le build.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[2];
const SPEC = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const types = SPEC.types;

const fail = (m) => { console.error('register-types : ' + m); process.exit(1); };
const file = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(file(p), 'utf8');
const write = (p, s) => {
    fs.mkdirSync(path.dirname(file(p)), { recursive: true });
    fs.writeFileSync(file(p), s);
};
const replaceOnce = (p, from, to) => {
    const s = read(p);
    if (!s.includes(from)) { fail(`motif introuvable dans ${p} : ${from}`); }
    write(p, s.replace(from, to));
};
const q = (list) => list.map((t) => `'${t}'`).join(', ');
const dq = (list) => list.map((t) => `"${t}"`).join(', ');

// Contrôles de la table
const seen = new Set();
types.forEach((t) => {
    ['type', 'craft', 'appLabel', 'label', 'ext', 'stored', 'imports', 'firstVersion'].forEach((k) => {
        if (t[k] === undefined) { fail(`${t.type || '?'} : champ « ${k} » manquant`); }
    });
    if (!/^[a-z][a-z0-9]*$/.test(t.type)) { fail(`nom de type invalide : ${t.type}`); }
    if (seen.has(t.type)) { fail(`type en double : ${t.type}`); }
    seen.add(t.type);
    if (!['saveAs', 'saveBytes', 'import'].includes(t.firstVersion)) {
        fail(`${t.type} : firstVersion inconnue (${t.firstVersion})`);
    }
    if (!fs.existsSync(file(`www/common/onlyoffice/craft/${t.craft}/index.html`))) {
        fail(`${t.type} : build web de ${t.craft} absent (craft/versions.txt)`);
    }
    if (!t.builtin && !t.icon) { fail(`${t.type} : icône manquante`); }
});

// 1. Table lue par l'intégration
const client = {};
types.forEach((t) => {
    client[t.type] = {
        builtin: Boolean(t.builtin),
        craft: t.craft,
        appLabel: t.appLabel,
        label: t.label,
        ext: t.ext,
        stored: t.stored,
        imports: t.imports,
        firstVersion: t.firstVersion,
        newCmd: t.newCmd || null,
        control: Boolean(t.control),
        saveCmd: t.saveCmd === undefined ? 'file.save' : t.saveCmd,
        readView: t.readView || null,
        mediaImport: Boolean(t.mediaImport)
    };
});
write('www/common/craft/types.js',
    '// Généré au build par craft/register-types.js depuis craft/types.json : ne pas modifier.\n' +
    `define([], function () {\n    return ${JSON.stringify(client, null, 4).replace(/\n/g, '\n    ')};\n});\n`);

const extra = types.filter((t) => !t.builtin);
if (!extra.length) {
    console.log('register-types : aucun nouveau type');
    process.exit(0);
}
const names = extra.map((t) => t.type);

// 2. Pages des nouveaux types, dérivées de celles de Document
const docIndex = read('www/doc/index.html');
const docInner = read('www/doc/inner.html');
if (!docIndex.includes('/common/craft/main.js') || !docInner.includes('/common/craft/inner.js')) {
    fail('www/doc n\'est pas branché sur l\'intégration (lancer patch-cryptpad.sh avant)');
}
if (!docInner.includes('class="cp-app-doc"')) { fail('classe cp-app-doc absente de www/doc/inner.html'); }
extra.forEach((t) => {
    const fav = t.favicon || 'doc';
    write(`www/${t.type}/index.html`, docIndex.replace(/favicon-doc\./g, `favicon-${fav}.`));
    write(`www/${t.type}/inner.html`, docInner.replace('class="cp-app-doc"', `class="cp-app-${t.type}"`));
    write(`www/${t.type}/export.js`,
        `// Généré par craft/register-types.js\ndefine(['/common/craft/export.js'], function (Export) { return Export.make('${t.type}'); });\n`);
    write(`www/${t.type}/trim-history.js`,
        `// Généré par craft/register-types.js : même format que les documents OnlyOffice\ndefine(['/common/onlyoffice/trim-history.js'], function (Trim) { return Trim; });\n`);
});

// 3. Configuration des applications
const AC = 'www/common/application_config_internal.js';
replaceOnce(AC, "'sheet', 'doc', 'presentation',", `'sheet', 'doc', 'presentation', ${q(names)},`);
replaceOnce(AC, "AppConfig.registeredOnlyTypes = ['file', 'contacts', 'notifications', 'support'",
    `AppConfig.registeredOnlyTypes = ['file', 'contacts', 'notifications', 'support', ${q(names)}`);
replaceOnce(AC, "        sheet: 'sheet',\n",
    "        sheet: 'sheet',\n" + extra.map((t) => `        ${t.type}: 'craft-${t.type}',\n`).join(''));

// 4. Icônes (noms Lucide embarqués par CryptPad)
const lucide = read('customize.dist/lucide.js');
extra.forEach((t) => {
    const pascal = t.icon.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
    if (!new RegExp(`const ${pascal} = \\[`).test(lucide)) { fail(`${t.type} : icône Lucide « ${t.icon} » absente`); }
});
replaceOnce('www/common/common-icons.js', '"presentation": "cp-file-oo-presentation",\n',
    '"presentation": "cp-file-oo-presentation",\n' +
    extra.map((t) => `        "craft-${t.type}": "${t.icon}",\n`).join(''));

// 5. Libellés
[['en', 'www/common/translations/messages.json'], ['fr', 'www/common/translations/messages.fr.json']]
    .forEach(([lang, p]) => {
        const json = JSON.parse(read(p));
        if (!json.type) { fail(`${p} : clé « type » absente`); }
        extra.forEach((t) => { json.type[t.type] = t.label[lang] || t.label.en; });
        write(p, JSON.stringify(json, null, 4) + '\n');
    });

// 6. Traités comme les types OnlyOffice
['www/common/pad-types.js', 'src/common/pad-types.js'].forEach((p) => {
    if (!fs.existsSync(file(p))) { return; }
    replaceOnce(p, 'const OO_APPS = ["sheet", "doc", "presentation"];',
        `const OO_APPS = ["sheet", "doc", "presentation", ${dq(names)}];`);
});
replaceOnce('www/common/sframe-common-outer.js',
    "var isOO = ['sheet', 'doc', 'presentation'].indexOf(parsed.type) !== -1;",
    `var isOO = ['sheet', 'doc', 'presentation', ${q(names)}].indexOf(parsed.type) !== -1;`);

console.log(`register-types : ${names.join(', ')} déclarés`);
