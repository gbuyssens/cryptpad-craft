# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Test de bout en bout de l'intégration Craft dans une instance CryptPad jetable.

Pour chaque type (doc, sheet, presentation) :
  1. création du pad : la version 1 (vierge, au format natif) doit apparaître ;
  2. saisie par l'API de l'app, enregistrement : version 2 ;
  3. rechargement : le fichier rechargé (déchiffré depuis le serveur) contient
     le texte saisi ;
  4. second onglet : il suit une nouvelle version enregistrée par le premier ;
     modifié localement, il affiche le bandeau au lieu d'écraser son travail ;
  5. lien en lecture seule : ouverture sans possibilité d'enregistrer ;
  6. export (celui du Drive) : rend le fichier de la dernière version.

Usage (navigateur dans l'espace réseau du conteneur CryptPad) :
    python3 e2e.py http://localhost:3000 /sortie [doc,sheet,presentation]
"""
import asyncio
import base64
import json
import math
import struct
import zlib
import secrets
import sys
import time

from playwright.async_api import async_playwright

BASE = sys.argv[1].rstrip("/")
OUT = sys.argv[2]
TYPES = sys.argv[3].split(",") if len(sys.argv) > 3 else ["doc", "sheet", "presentation", "autosave", "collab", "pdfcraft",
                                                       "ouvrir", "filmcraft", "figcraft", "cadcraft"]
SANDBOX = BASE.replace(":3000", ":3001")
CRAFT = {"doc": "wordcraft", "sheet": "gridcraft", "presentation": "deckcraft", "pdfcraft": "pdfcraft",
         "filmcraft": "filmcraft", "figcraft": "figcraft", "cadcraft": "cadcraft"}
TEXT = {"doc": "Bonjour CryptPad", "sheet": "Bonjour CryptPad", "presentation": "Bonjour CryptPad", "pdfcraft": "Bonjour CryptPad"}

rapport = {"etapes": [], "console": []}


def note(etape, ok, **info):
    rapport["etapes"].append({"etape": etape, "ok": bool(ok), **info})
    print(("OK  " if ok else "ÉCHEC ") + etape, json.dumps(info, ensure_ascii=False)[:300], flush=True)


async def inner(page, typ, timeout=90):
    t0 = time.time()
    while time.time() - t0 < timeout:
        for f in page.frames:
            if f.url.startswith(f"{SANDBOX}/{typ}/inner.html"):
                return f
        await asyncio.sleep(0.5)
    raise TimeoutError(f"cadre interne {typ}")


async def craft(frame, typ, cmd, params=None):
    return await frame.evaluate(
        """([app, cmd, params]) => document.getElementById('cp-app-craft-frame')
              .contentWindow[app].execute(cmd, params)""",
        [CRAFT[typ], cmd, params or {}],
    )


async def rev(frame):
    return await frame.evaluate("() => (window.APP && APP.content && APP.content.craft && APP.content.craft.rev) || 0")


async def wait_rev(frame, minimum, timeout=120):
    await frame.wait_for_function(
        "(m) => window.APP && APP.content && APP.content.craft && APP.content.craft.rev >= m && !APP.committing",
        arg=minimum, timeout=timeout * 1000,
    )


async def wait_app(frame, timeout=180):
    await frame.wait_for_function("() => window.APP && APP.appReady && APP.docOpen", timeout=timeout * 1000)


async def file_contains(frame, text):
    """Cherche le texte dans les XML de l'archive actuellement affichée."""
    return await frame.evaluate(
        """(text) => new Promise((resolve) => {
            require(['/components/jszip/dist/jszip.min.js'], (JSZip) => {
                JSZip.loadAsync(APP.currentBytes).then(async (z) => {
                    const names = Object.keys(z.files).filter(n => n.endsWith('.xml') || n.endsWith('.json'));
                    for (const n of names) {
                        const s = await z.file(n).async('string');
                        if (s.includes(text)) { return resolve(n); }
                    }
                    resolve(false);
                }, (e) => resolve('ERR ' + e));
            });
        })""",
        text,
    )


async def register(page):
    user = "essai" + secrets.token_hex(3)
    pw = secrets.token_urlsafe(18)
    await page.goto(f"{BASE}/register/")
    await page.fill("#username", user)
    await page.fill("#password", pw)
    await page.fill("#password-confirm", pw)
    if await page.locator("#accept-terms").count():
        await page.check("#accept-terms")
    await page.click("button#register")
    ok = page.locator("button.ok").last
    await ok.wait_for(state="visible", timeout=30000)
    t0 = time.time()
    while not await ok.is_enabled() and time.time() - t0 < 30:
        await asyncio.sleep(0.5)
    await ok.click()
    await page.wait_for_url("**/drive/**", timeout=180000)
    note("inscription", True, utilisateur=user)


async def run_type(ctx, page, typ):
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001 - pas d'écran de création
        pass
    fr = await inner(page, typ)
    await wait_rev(fr, 1, timeout=int(sys.argv[4]) if len(sys.argv) > 4 else 240)
    v1 = await fr.evaluate("() => ({name: APP.content.craft.name, n: Object.keys(APP.content.hashes).length, by: APP.content.craft.savedBy})")
    note(f"{typ} : version 1 créée", v1["n"] == 1, **v1)
    url = page.url
    await page.screenshot(path=f"{OUT}/{typ}-1-creation.png")

    # Saisie puis enregistrement
    if typ == "doc":
        await craft(fr, typ, "text.insert", {"text": TEXT[typ]})
    elif typ == "sheet":
        await craft(fr, typ, "cell.set", {"cell": "A1", "input": TEXT[typ]})
    else:
        await craft(fr, typ, "shape.insert", {"preset": "roundRect", "rect": [80, 80, 360, 120], "text": TEXT[typ]})
    await asyncio.sleep(1)
    dirty = await fr.evaluate("() => APP.dirty")
    await craft(fr, typ, "file.save")
    await wait_rev(fr, 2)
    v2 = await fr.evaluate("() => ({name: APP.content.craft.name, rev: APP.content.craft.rev, status: document.querySelector('.cp-app-craft-status') && document.querySelector('.cp-app-craft-status').textContent})")
    note(f"{typ} : saisie enregistrée (version 2)", v2["rev"] == 2, sale_avant=dirty, **v2)
    await page.screenshot(path=f"{OUT}/{typ}-2-saisie.png")

    # Rechargement complet : le fichier vient du serveur, déchiffré
    await page.goto("about:blank")
    await page.goto(url)
    fr = await inner(page, typ)
    await wait_app(fr)
    await asyncio.sleep(2)
    found = await file_contains(fr, TEXT[typ])
    note(f"{typ} : texte retrouvé après rechargement", bool(found) and not str(found).startswith("ERR"), dans=found)
    await page.screenshot(path=f"{OUT}/{typ}-3-recharge.png")

    # Second onglet : suit les versions du premier
    page2 = await ctx.new_page()
    await page2.goto(url)
    fr2 = await inner(page2, typ)
    await wait_app(fr2)
    k_before = await fr2.evaluate("() => APP.loadedKey")
    if typ == "doc":
        await craft(fr, typ, "text.insert", {"text": " suite"})
    elif typ == "sheet":
        await craft(fr, typ, "cell.set", {"cell": "A2", "input": "suite"})
    else:
        await craft(fr, typ, "slide.new", {"title": "Suite"})
    await craft(fr, typ, "file.save")
    await wait_rev(fr, 3)
    k_new = await fr.evaluate("() => APP.loadedKey")
    try:
        await fr2.wait_for_function("(k) => APP.loadedKey === k && APP.appReady && APP.docOpen", arg=k_new, timeout=90000)
        suivi = True
    except Exception:  # noqa: BLE001
        suivi = False
    note(f"{typ} : le second onglet charge la nouvelle version", suivi and k_before != k_new)

    # Conflit : l'onglet 2 a des modifications, l'onglet 1 enregistre
    if typ == "doc":
        await craft(fr2, typ, "text.insert", {"text": " local"})
    elif typ == "sheet":
        await craft(fr2, typ, "cell.set", {"cell": "B1", "input": "local"})
    else:
        await craft(fr2, typ, "slide.new", {"title": "Local"})
    try:
        await fr2.wait_for_function("() => APP.dirty", timeout=15000)
        sale = True
    except Exception:  # noqa: BLE001
        sale = False
    k2_avant = await fr2.evaluate("() => APP.loadedKey")
    if typ == "doc":
        await craft(fr, typ, "text.insert", {"text": " encore"})
    elif typ == "sheet":
        await craft(fr, typ, "cell.set", {"cell": "A3", "input": "encore"})
    else:
        await craft(fr, typ, "slide.new", {"title": "Encore"})
    await craft(fr, typ, "file.save")
    await wait_rev(fr, 4)
    await asyncio.sleep(4)
    banniere = await fr2.evaluate("() => { const b = document.getElementById('cp-app-craft-banner'); return b && getComputedStyle(b).display !== 'none' ? b.textContent : null; }")
    k2_apres = await fr2.evaluate("() => APP.loadedKey")
    note(f"{typ} : modifié localement, le second onglet garde son travail et prévient",
         sale and banniere is not None and k2_avant == k2_apres, sale=sale, bandeau=(banniere or "")[:120])
    await page2.screenshot(path=f"{OUT}/{typ}-4-conflit.png")
    await page2.close()

    # Lecture seule
    ro_href = await fr.evaluate("""() => new Promise((res) => APP.framework._.sfCommon.getPadAttribute('roHref',
        (err, val) => res(err ? null : val)))""")
    if ro_href:
        page3 = await ctx.new_page()
        await page3.goto(f"{BASE}{ro_href}")
        fr3 = await inner(page3, typ)
        await wait_app(fr3)
        ro = await fr3.evaluate("() => ({ro: APP.framework.isReadOnly(), status: document.querySelector('.cp-app-craft-status').textContent, rev: APP.content.craft.rev})")
        note(f"{typ} : lien en lecture seule", ro["ro"] is True, **ro)
        await page3.screenshot(path=f"{OUT}/{typ}-5-lecture.png")
        await page3.close()
    else:
        note(f"{typ} : lien en lecture seule", False, raison="roHref introuvable")

    # Export du Drive (export.js)
    exp = await fr.evaluate(
        """(typ) => new Promise((resolve) => {
            require(['/' + typ + '/export.js'], (E) => {
                E.main(APP.content, (blob, ext) => {
                    if (!blob || !blob.arrayBuffer) { return resolve({vide: true}); }
                    blob.arrayBuffer().then((ab) => {
                        const u = new Uint8Array(ab);
                        resolve({taille: u.length, ext: ext, zip: u[0] === 0x50 && u[1] === 0x4b});
                    });
                });
            });
        })""",
        typ,
    )
    note(f"{typ} : export du Drive", exp.get("zip") is True, **exp)


async def ui_status(fr):
    return await fr.evaluate("""() => { const s = document.querySelector('.cp-toolbar-title .cp-app-craft-status');
        return s ? [s.getAttribute('data-state'), s.textContent] : null; }""")


async def run_autosave(ctx, page):
    """Sans Ctrl+S : l'état affiché sous le titre est celui du fichier (pas celui du pad),
    quitter la page avec des modifications non enregistrées demande confirmation et lance
    l'enregistrement, et l'autosave enregistre en quelques secondes."""
    typ = "doc"
    page = await ctx.new_page()  # page à part : on la « ferme » pour tester le départ
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001
        pass
    fr = await inner(page, typ)
    await wait_rev(fr, 1)
    await wait_app(fr)
    await asyncio.sleep(2)
    url = page.url
    r0 = await rev(fr)
    spinner = await fr.evaluate("() => { const s = document.querySelector('.cp-toolbar-spinner'); return s ? getComputedStyle(s).display : 'absent'; }")
    # Frappe réelle dans l'app (vaut aussi activation utilisateur pour le navigateur)
    box = await fr.locator("#cp-app-craft-frame").bounding_box()
    await page.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.55)
    await page.keyboard.type("Sans Ctrl S")
    await fr.wait_for_function("() => APP.dirty", timeout=15000)
    st = await ui_status(fr)
    note("autosave : sous le titre, « non enregistré » au lieu du « Saved » de CryptPad",
         bool(st) and st[0] == "dirty" and spinner == "none", etat=st, indicateur_cryptpad=spinner)

    dialogs = []

    async def on_dialog(d):
        dialogs.append(d.type)
        await d.dismiss()
    envoye = await fr.evaluate("() => APP.unsavedSent")
    diag = await page.evaluate("""() => { const e = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(e);
        return { prevenu: e.defaultPrevented,
                 activation: navigator.userActivation ? navigator.userActivation.hasBeenActive : null }; }""")
    page.on("dialog", on_dialog)
    # Fermer l'onglet comme le ferait l'utilisateur (gestionnaires beforeunload exécutés)
    await page.close(run_before_unload=True)
    await asyncio.sleep(2)
    page.remove_listener("dialog", on_dialog)
    note("autosave : quitter avec des modifications non enregistrées demande confirmation",
         "beforeunload" in dialogs and not page.is_closed(), dialogues=dialogs, page_principale=diag, etat_envoye=envoye)
    if page.is_closed():
        return

    await wait_rev(fr, r0 + 1, timeout=60)
    await fr.wait_for_function("() => !APP.dirty && !APP.committing", timeout=30000)
    st = await ui_status(fr)
    await asyncio.sleep(6)
    versions = await fr.evaluate("""() => Object.keys(APP.content.hashes).map(Number).sort((a, b) => a - b)
        .map((k) => k + (APP.content.hashes[k].auto ? ':auto' : ':manuel'))""")
    note("autosave : version enregistrée sans Ctrl+S, état « enregistré »", bool(st) and st[0] == "saved",
         etat=st, rev=await rev(fr), versions=versions)
    note("autosave : enregistrements automatiques rapprochés regroupés en une seule version",
         versions == ["1:manuel", "2:auto"], versions=versions)

    dialogs.clear()
    page.on("dialog", on_dialog)
    await page.close(run_before_unload=True)
    await asyncio.sleep(2)
    ferme = page.is_closed()
    page = await ctx.new_page()
    await page.goto(url)
    fr = await inner(page, typ)
    await wait_app(fr)
    await asyncio.sleep(2)
    found = await file_contains(fr, "Sans Ctrl S")
    note("autosave : départ sans confirmation une fois enregistré, texte retrouvé au retour",
         ferme and not dialogs and bool(found) and not str(found).startswith("ERR"), dans=found, dialogues=dialogs)
    await page.close()


async def pen_state(fr):
    return await fr.evaluate("""() => { const s = APP.penState || {}; const f = document.getElementById('cp-app-craft-frame');
        const bar = document.getElementById('cp-app-craft-pen');
        const pres = document.querySelector('.cp-toolbar-title .cp-app-craft-presence');
        return { mine: !!s.mine, locked: !!s.locked, holder: s.holder ? s.holder.name : null,
                 inert: !!(document.getElementById('cp-app-craft-lock') && document.getElementById('cp-app-craft-lock').offsetParent), bar: bar && bar.offsetParent ? bar.textContent : '',
                 presence: pres && pres.offsetParent ? pres.textContent : '', key: APP.loadedKey }; }""")


async def wait_pen(fr, predicate, timeout=40):
    t0 = time.time()
    st = None
    while time.time() - t0 < timeout:
        st = await pen_state(fr)
        if predicate(st):
            return st, True
        await asyncio.sleep(0.5)
    return st, False


async def type_in_app(page, fr, text):
    box = await fr.locator("#cp-app-craft-frame").bounding_box()
    await page.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.55)
    await page.keyboard.type(text)


async def run_collab(browser, page):
    """Deux personnes sur le même document (#2, #3) : la première qui modifie a la main,
    l'autre suit en direct sans pouvoir modifier, demande la main, l'obtient ; la main se
    libère après inactivité."""
    typ = "doc"
    await page.goto(f"{BASE}/{typ}/")
    fa = await inner(page, typ)
    create = fa.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001
        pass
    fa = await inner(page, typ)
    await wait_rev(fa, 1)
    await wait_app(fa)
    # Lien de partage en modification (la barre d'adresse montre un lien protégé,
    # que seul le Drive de son propriétaire sait ouvrir)
    edit_href = await fa.evaluate("""() => new Promise((res) => APP.framework._.sfCommon.getPadAttribute('href',
        (err, val) => res(err ? null : val)))""")

    ctx_b = await browser.new_context(viewport={"width": 1400, "height": 900}, locale="fr-FR")
    pb = await ctx_b.new_page()
    await register(pb)
    await pb.goto(f"{BASE}{edit_href}")
    fb = await inner(pb, typ)
    await wait_app(fb)
    await asyncio.sleep(3)

    # Compteurs de B avant tout : chargements de l'app, ouvertures sur place (#11)
    charges_b = await fb.evaluate("() => [APP.frameLoads || 0, APP.frameReplaces || 0]")

    # A modifie : A a la main, B est verrouillé et voit qui modifie
    await type_in_app(page, fa, "Alice tape")
    sa, ok_a = await wait_pen(fa, lambda s: s["mine"])
    sb, ok_b = await wait_pen(fb, lambda s: s["locked"] and s["inert"] and s["holder"])
    note("collaboration : la première qui modifie a la main, l'autre est verrouillé et voit qui modifie",
         ok_a and ok_b and bool(sb["presence"]), a=sa, b=sb)
    await pb.screenshot(path=f"{OUT}/collab-1-suivi.png")

    # L'enregistrement automatique de A arrive chez B, en direct, sans recharger son éditeur (#11)
    await wait_rev(fa, 2, timeout=60)
    key_a = await fa.evaluate("() => APP.loadedKey")
    sb, ok = await wait_pen(fb, lambda s: s["key"] == key_a, timeout=40)
    found = await file_contains(fb, "Alice tape") if ok else False
    note("collaboration : B suit en direct la version enregistrée par A", ok and bool(found), b_charge=ok, dans=found)
    await fb.wait_for_function("() => APP.docOpen", timeout=30000)
    apres_b = await fb.evaluate("() => [APP.frameLoads || 0, APP.frameReplaces || 0, document.title]")
    texte_b = await craft(fb, "doc", "document.text")
    note("collaboration : la nouvelle version s'ouvre sur place, sans recharger l'éditeur de B",
         apres_b[0] == charges_b[0] and apres_b[1] > charges_b[1] and "Alice tape" in str(texte_b),
         rechargements=[charges_b[0], apres_b[0]], ouvertures_sur_place=[charges_b[1], apres_b[1]],
         texte_affiche=str(texte_b)[:80])

    # A continue d'écrire ; B demande la main : A enregistre puis la lui passe. B doit
    # avoir fini de charger avant qu'A écrive : sinon, sous charge, A rend la main pour
    # inactivité (60 s) avant que B ait pu la demander.
    await wait_app(fb)
    await type_in_app(page, fa, " encore")
    try:
        await fa.wait_for_function("() => APP.dirty", timeout=20000)
    except Exception:  # noqa: BLE001
        pass
    da = await fa.evaluate("""() => ({ dirty: APP.dirty, rev: APP.content.craft.rev, pen: APP.penState && APP.penState.mine,
        lock: !!document.getElementById('cp-app-craft-lock').offsetParent,
        actif: document.activeElement && (document.activeElement.id || document.activeElement.tagName) })""")
    sb, okb = await wait_pen(fb, lambda s: s["locked"], timeout=20)
    note("collaboration : A reprend la main en écrivant de nouveau, B repasse en suivi", da.get("dirty") is True and okb, a=da, b=sb)
    sb, okb = await wait_pen(fb, lambda s: s["locked"] and "Demander" in s["bar"], timeout=20)
    if not okb:
        for nom, f in (("A", fa), ("B", fb)):
            d = await f.evaluate("""() => ({ dirty: APP.dirty, open: APP.docOpen, key: (APP.loadedKey || '').slice(-6),
                last: (APP.content.hashes[Math.max(...Object.keys(APP.content.hashes).map(Number))] || {}).file.slice(-6),
                sig: APP.penSig, pen: APP.pen.debug() })""")
            rapport["console"].append(f"[diag avant demande {nom}] " + json.dumps(d))
    await fb.locator("#cp-app-craft-pen button").first.click()
    # A est verrouillé dès la demande et ne peut pas reprendre la main en tapant (#7)
    sa, ok_lock = await wait_pen(fa, lambda s: s["locked"] and s["inert"], timeout=15)
    await type_in_app(page, fa, " je tente")
    sb, ok_b = await wait_pen(fb, lambda s: s["mine"] and not s["inert"], timeout=90)
    sa, ok_a = await wait_pen(fa, lambda s: s["locked"] and s["inert"] and not s["mine"], timeout=20)
    a_sale = await fa.evaluate("() => APP.dirty")
    note("collaboration : B demande la main et l'obtient, A verrouillé dès la demande ne la reprend pas",
         ok_lock and ok_a and ok_b and not a_sale, a=sa, b=sb, a_modifie=a_sale)

    # B modifie, A reçoit
    await wait_app(fb)
    await type_in_app(pb, fb, " Bob ajoute")
    try:
        await fb.wait_for_function("() => APP.dirty", timeout=20000)
    except Exception:  # noqa: BLE001
        pass
    diag = await fb.evaluate("""() => ({ dirty: APP.dirty, inert: !!document.getElementById('cp-app-craft-lock').offsetParent,
        actif: document.activeElement && (document.activeElement.id || document.activeElement.tagName),
        rev: APP.content.craft.rev, pen: APP.penState && APP.penState.mine })""")
    note("collaboration : la frappe de B atteint l'éditeur une fois la main reçue", diag.get("dirty") is True, **diag)
    await wait_rev(fb, 3, timeout=60)
    key_b = await fb.evaluate("() => APP.loadedKey")
    sa, ok = await wait_pen(fa, lambda s: s["key"] == key_b, timeout=40)
    found = await file_contains(fa, "Bob ajoute") if ok else False
    note("collaboration : A suit en direct la version enregistrée par B", ok and bool(found), dans=found)

    # La discussion s'ouvre à côté de l'éditeur, pas dessous (#8)
    try:
        await fa.locator("#cp-toolbar-chat-drawer-open button").first.click(timeout=10000)
        await asyncio.sleep(1.5)
        geo = await fa.evaluate("""() => { const d = document.querySelector('.cp-toolbar-chat-drawer');
            const m = document.getElementById('cp-app-craft-main');
            if (!d || !m || !d.offsetParent) { return null; }
            const a = d.getBoundingClientRect(), b = m.getBoundingClientRect();
            return { chat: [Math.round(a.x), Math.round(a.y), Math.round(a.width), Math.round(a.height)],
                     editeur: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }; }""")
        await page.screenshot(path=f"{OUT}/collab-chat.png")
        cote = bool(geo) and abs(geo["chat"][1] - geo["editeur"][1]) < 50 and (
            geo["chat"][0] + geo["chat"][2] <= geo["editeur"][0] + 2 or geo["chat"][0] >= geo["editeur"][0] + geo["editeur"][2] - 2)
    except Exception as exc:  # noqa: BLE001
        cote, geo = False, {"erreur": repr(exc)[:200]}
    note("collaboration : la discussion s'ouvre à côté de l'éditeur", cote, **(geo or {}))
    try:  # refermer la discussion : simple confort pour la suite
        await fa.locator("#cp-toolbar-chat-drawer-open button").first.click(timeout=5000)
    except Exception:  # noqa: BLE001
        pass

    # Inactivité : la main se libère, plus personne n'est verrouillé
    sa, ok_a = await wait_pen(fa, lambda s: not s["locked"] and not s["inert"], timeout=120)
    sb, ok_b = await wait_pen(fb, lambda s: not s["mine"], timeout=10)
    note("collaboration : la main se libère après 60 s sans modification", ok_a and ok_b, a=sa, b=sb)
    await ctx_b.close()


def mini_pdf(text):
    """Un PDF d'une page, valide, avec `text` en clair dans le flux."""
    stream = f"BT /F1 24 Tf 72 720 Td ({text}) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


async def run_pdf(ctx, page):
    typ = "pdfcraft"
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001
        pass
    fr = await inner(page, typ)
    await wait_app(fr)
    await asyncio.sleep(1)
    banniere = await fr.evaluate("() => { const b = document.getElementById('cp-app-craft-banner'); return b && getComputedStyle(b).display !== 'none' ? b.textContent : null; }")
    note("pdfcraft : document neuf, invitation à ouvrir un fichier", banniere is not None and "Drive" in banniere, bandeau=(banniere or "")[:100])
    menu = await fr.evaluate("() => !!document.querySelector('.cp-toolbar-icon-craftpick')")
    note("pdfcraft : entrée « Choisir dans le Drive » dans le menu", menu)
    b64 = base64.b64encode(mini_pdf(TEXT[typ])).decode()
    await fr.evaluate("""(b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); }
        return APP.adoptFile('essai.pdf', u); }""", b64)
    await wait_rev(fr, 1)
    v1 = await fr.evaluate("() => ({name: APP.content.craft.name, rev: APP.content.craft.rev})")
    note("pdfcraft : le PDF importé devient la version 1", v1["rev"] == 1, **v1)
    url = page.url
    await page.goto("about:blank")
    await page.goto(url)
    fr = await inner(page, typ)
    await wait_app(fr)
    await asyncio.sleep(2)
    magic = await fr.evaluate("() => APP.currentBytes ? String.fromCharCode.apply(null, APP.currentBytes.slice(0, 5)) : null")
    texte = await fr.evaluate("(t) => APP.currentBytes ? new TextDecoder('latin1').decode(APP.currentBytes).includes(t) : false", TEXT[typ])
    note("pdfcraft : PDF rechargé depuis le serveur", magic == "%PDF-" and texte, debut=magic)
    await page.screenshot(path=f"{OUT}/{typ}-2-recharge.png")
    ro_href = await fr.evaluate("""() => new Promise((res) => APP.framework._.sfCommon.getPadAttribute('roHref',
        (err, val) => res(err ? null : val)))""")
    if ro_href:
        p3 = await ctx.new_page()
        await p3.goto(f"{BASE}{ro_href}")
        f3 = await inner(p3, typ)
        await wait_app(f3)
        ro = await f3.evaluate("() => ({ro: APP.framework.isReadOnly(), rev: APP.content.craft.rev})")
        note("pdfcraft : lien en lecture seule", ro["ro"] is True, **ro)
        await p3.close()
    exp = await fr.evaluate(
        """(typ) => new Promise((resolve) => {
            require(['/' + typ + '/export.js'], (E) => {
                E.main(APP.content, (blob, ext) => {
                    if (!blob || !blob.arrayBuffer) { return resolve({vide: true}); }
                    blob.arrayBuffer().then((ab) => {
                        const u = new Uint8Array(ab);
                        resolve({taille: u.length, ext: ext, pdf: String.fromCharCode.apply(null, u.slice(0, 5)) === '%PDF-'});
                    });
                });
            });
        })""", typ)
    note("pdfcraft : export du Drive", exp.get("pdf") is True, **exp)


async def run_open_with(ctx, page):
    """Un PDF déposé dans le Drive s'ouvre dans PdfCraft (menu du Drive et visionneuse)."""
    typ = "pdfcraft"
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001
        pass
    fr = await inner(page, typ)
    await wait_app(fr)
    b64 = base64.b64encode(mini_pdf("Ancien PDF du Drive")).decode()
    # Dépôt dans le Drive, comme un glisser-déposer (fichier rangé à la racine)
    href = await fr.evaluate("""(b64) => new Promise((resolve) => {
        const bin = atob(b64); const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); }
        const common = APP.framework._.sfCommon;
        const fm = common.createFileManager({ noHandlers: true,
            onUploaded: (ev, data) => { if (ev && ev.callback) { ev.callback(data); } } });
        const blob = new Blob([u], { type: 'application/pdf' }); blob.name = 'ancien.pdf';
        fm.handleFile(blob, { callback: (data) => resolve(data && data.url) }, { name: 'ancien.pdf', owned: true });
    })""", b64)
    note("ouvrir avec : PDF déposé dans le Drive", bool(href), href=(href or "")[:30])
    await asyncio.sleep(3)

    # Visionneuse : entrée « Ouvrir dans PDF »
    await page.goto(f"{BASE}{href}")
    viewer = None
    for _ in range(60):
        viewer = next((f for f in page.frames if "/file/inner.html" in f.url), None)
        if viewer:
            break
        await asyncio.sleep(0.5)
    entry = viewer.locator(".cp-toolbar-icon-craftopen-pdfcraft")
    try:
        await entry.first.wait_for(state="attached", timeout=60000)
        vu = True
    except Exception:  # noqa: BLE001
        vu = False
    note("ouvrir avec : entrée dans la visionneuse", vu)
    # Le PDF s'affiche dans PdfCraft (et non l'aperçu de CryptPad)
    try:
        await viewer.locator("#cp-app-craft-viewer iframe").wait_for(state="attached", timeout=60000)
        pris = True
    except Exception:  # noqa: BLE001
        pris = False
    info = await viewer.evaluate("() => { const b = document.querySelector('.cp-app-craft-viewer-banner'); return b ? b.textContent : null; }")
    note("visionneuse : le PDF du Drive s'ouvre dans PdfCraft", pris and bool(info), bandeau=(info or "")[:80])
    craft_fr = None
    for _ in range(120):
        craft_fr = next((f for f in page.frames if "/pdfcraft/index.html" in f.url), None)
        if craft_fr:
            break
        await asyncio.sleep(0.5)
    if craft_fr:
        await asyncio.sleep(5)
        await craft_fr.evaluate("""(b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); }
            parent.postMessage({ type: 'pdfcraft:save', name: 'ancien.pdf', saveAs: false, bytes: u.buffer }, location.origin, [u.buffer]); }""", b64)
        copie = None
        for _ in range(60):
            copie = await viewer.evaluate("() => new Promise((r) => require(['/common/craft/viewer.js'], (V) => r(V.lastCopy || null)))")
            if copie:
                break
            await asyncio.sleep(1)
        note("visionneuse : un enregistrement crée une copie dans le Drive", bool(copie) and copie.get("name") == "ancien (modifié).pdf",
             copie=(copie or {}).get("name"))
    await page.screenshot(path=f"{OUT}/ouvrir-avec-1-visionneuse.png")

    # Drive : clic droit sur le fichier, « Ouvrir dans PDF »
    await page.goto(f"{BASE}/drive/")
    drv = None
    for _ in range(60):
        drv = next((f for f in page.frames if "/drive/inner.html" in f.url), None)
        if drv:
            break
        await asyncio.sleep(0.5)
    item = drv.locator(".cp-app-drive-element-row, .cp-app-drive-element").filter(has_text="ancien.pdf").first
    await item.wait_for(state="visible", timeout=60000)
    await item.click(button="right")
    menu = drv.locator("a.cp-app-drive-context-openinpdfcraft").first
    try:
        await menu.wait_for(state="visible", timeout=10000)
        visible = True
    except Exception:  # noqa: BLE001
        visible = False
    autres = await drv.evaluate("() => [...document.querySelectorAll('.cp-contextmenu a.dropdown-item')].filter(a => a.offsetParent).map(a => a.className.replace(/.*context-([a-z]+).*/, '$1'))")
    note("ouvrir avec : entrée « Ouvrir dans PDF » au clic droit", visible, visibles=autres)
    await page.screenshot(path=f"{OUT}/ouvrir-avec-2-menu.png")
    if not visible:
        return
    async with ctx.expect_page() as info:
        await menu.click()
    newp = await info.value
    fr2 = await inner(newp, typ)
    # CryptPad propose son écran de création (propriétaire, mot de passe…), comme pour .docx
    create2 = fr2.locator(".cp-creation-create button").first
    try:
        await create2.wait_for(state="visible", timeout=20000)
        await create2.click()
    except Exception:  # noqa: BLE001
        pass
    fr2 = await inner(newp, typ)
    try:
        await wait_rev(fr2, 1, timeout=120)
    except Exception:
        etat = await fr2.evaluate("""() => JSON.stringify({ready: window.APP && APP.appReady, key: window.APP && APP.loadedKey,
            from: window.APP && APP.framework && APP.framework._.cpNfInner.metadataMgr.getPrivateData().fromFileData,
            bandeau: (document.getElementById('cp-app-craft-banner') || {}).textContent}).slice(0, 600)""")
        await newp.screenshot(path=f"{OUT}/ouvrir-avec-3-echec.png")
        note("ouvrir avec : nouveau document PDF dont la version 1 est le fichier", False, etat=etat)
        return
    v1 = await fr2.evaluate("() => ({name: APP.content.craft.name, rev: APP.content.craft.rev, pdf: APP.currentBytes ? String.fromCharCode.apply(null, APP.currentBytes.slice(0, 5)) : null})")
    note("ouvrir avec : nouveau document PDF dont la version 1 est le fichier", v1["rev"] == 1 and v1["pdf"] == "%PDF-", **v1)
    await newp.screenshot(path=f"{OUT}/ouvrir-avec-3-pdfcraft.png")
    await newp.close()


def png(w=320, h=180):
    raw = b"".join(b"\x00" + b"".join(bytes([x * 255 // w, y * 255 // h, 160]) for x in range(w)) for y in range(h))

    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) +
            chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def wav(seconds=2, rate=48000):
    frames = b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / rate))) for i in range(seconds * rate))
    return (b"RIFF" + struct.pack("<I", 36 + len(frames)) + b"WAVEfmt " +
            struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", len(frames)) + frames)


UPLOAD_JS = """([b64, name, mime]) => new Promise((resolve) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); }
    const common = APP.framework._.sfCommon;
    const fm = common.createFileManager({ noHandlers: true,
        onUploaded: (ev, data) => { if (ev && ev.callback) { ev.callback(data); } } });
    const blob = new Blob([u], { type: mime }); blob.name = name;
    fm.handleFile(blob, { callback: (data) => resolve(data && data.url) }, { name: name, owned: true });
})"""


async def run_film(ctx, page):
    typ = "filmcraft"
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001
        pass
    fr = await inner(page, typ)
    await wait_rev(fr, 1, timeout=240)
    v1 = await fr.evaluate("() => ({name: APP.content.craft.name, rev: APP.content.craft.rev})")
    note("montage : version 1 (projet vide) créée", v1["name"].endswith(".fcproj"), **v1)
    url = page.url
    vide = None
    for _ in range(20):
        vide = await fr.evaluate("() => { const b = document.getElementById('cp-app-craft-banner'); return b && getComputedStyle(b).display !== 'none' ? b.textContent : null; }")
        if vide:
            break
        await asyncio.sleep(0.5)
    bouton = await fr.evaluate("() => { const b = document.querySelector('.cp-toolbar-icon-craftmedia'); return !!(b && b.offsetParent); }")
    html = await fr.evaluate("() => { const b = document.getElementById('cp-app-craft-banner'); return b ? (b.getAttribute('style') || '') + ' || ' + b.innerHTML.slice(0, 200) : null; }")
    note("montage : bouton « Ajouter des médias » visible et bandeau de projet vide", bouton and bool(vide) and "Drive" in vide,
         bouton=bouton, bandeau=(vide or "")[:80], html=html)

    # Deux médias déposés dans le Drive, puis ajoutés au projet
    h_png = await fr.evaluate(UPLOAD_JS, [base64.b64encode(png()).decode(), "image-test.png", "image/png"])
    h_wav = await fr.evaluate(UPLOAD_JS, [base64.b64encode(wav()).decode(), "son-test.wav", "audio/wav"])
    for href, name, mime in ((h_png, "image-test.png", "image/png"), (h_wav, "son-test.wav", "audio/wav")):
        await fr.evaluate("(r) => APP.addMedia(r)", {"href": href, "name": name, "fileType": mime})
        await asyncio.sleep(2)
    await fr.wait_for_function("() => !APP.mediaSyncing", timeout=30000)
    nmedia = await fr.evaluate("() => (APP.content.craft.media || []).length")
    proj = await craft(fr, typ, "project.inspect")
    items = [c.get("item") for c in (proj.get("root", {}).get("children", []) if isinstance(proj, dict) else [])]
    note("montage : médias du Drive ajoutés au projet", nmedia == 2 and len(items) == 2, references=nmedia, elements=len(items))

    # Séquence, enregistrement
    seq = await craft(fr, typ, "file.newSequenceFromClip", {"items": items[:1]})
    await asyncio.sleep(2)
    await craft(fr, typ, "file.save")
    await wait_rev(fr, 2)
    proj1 = await craft(fr, typ, "project.inspect")
    n1 = len(proj1.get("root", {}).get("children", [])) if isinstance(proj1, dict) else -1
    note("montage : séquence créée et projet enregistré (version 2)", True, sequence=str(seq)[:80], elements=n1)
    await page.screenshot(path=f"{OUT}/montage-1-projet.png")

    # Un média arrivé dans FilmCraft hors de l'intégration (glisser-déposer) : recopié dans le Drive
    b64l = base64.b64encode(png(160, 90)).decode()
    await fr.evaluate("""(b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); }
        document.getElementById('cp-app-craft-frame').contentWindow.postMessage(
            { type: 'filmcraft:open', name: 'local.png', bytes: u.buffer }, location.origin, [u.buffer]); }""", b64l)
    await asyncio.sleep(4)
    await craft(fr, typ, "file.save")
    try:
        await fr.wait_for_function("() => (APP.content.craft.media || []).some(m => m.key === 'local.png' && m.href) && !APP.syncing && !APP.mediaSyncing", timeout=90000)
        recopie = True
    except Exception:  # noqa: BLE001
        recopie = False
    proj1 = await craft(fr, typ, "project.inspect")
    n1 = len(proj1.get("root", {}).get("children", [])) if isinstance(proj1, dict) else -1
    note("montage : média importé hors intégration recopié dans le Drive et référencé", recopie, elements=n1)
    await wait_rev(fr, 3)

    # Réouverture : les médias reviennent du Drive, rien ne manque
    await page.goto("about:blank")
    await page.goto(url)
    fr = await inner(page, typ)
    await wait_app(fr)
    await asyncio.sleep(4)
    missing = await craft(fr, typ, "media.findMissing")
    proj2 = await craft(fr, typ, "project.inspect")
    n2 = len(proj2.get("root", {}).get("children", [])) if isinstance(proj2, dict) else -1
    note("montage : rouvert sans média manquant ni doublon", isinstance(missing, dict) and missing.get("missing") == [] and n2 == n1,
         manquants=str(missing)[:120], elements_avant=n1, elements_apres=n2)
    await page.screenshot(path=f"{OUT}/montage-2-rouvert.png")

    # Export vidéo : déposé dans le Drive (le MP4/H.264 de FilmCraft web 0.21 est cassé en amont,
    # on exporte en QuickTime MJPEG)
    exp = await craft(fr, typ, "file.exportMedia", {"path": "Montage.mov", "format": "mjpeg"})
    try:
        await fr.wait_for_function("() => APP.lastExport && APP.lastExport.href", timeout=300000)
        info = await fr.evaluate("""() => new Promise((res) => require(['/common/craft/files.js'], (F) =>
            F.fetch(APP.lastExport.href).then((r) => res({name: APP.lastExport.name, taille: r.bytes.length,
                ftyp: String.fromCharCode.apply(null, r.bytes.slice(4, 8))}), (e) => res({erreur: String(e)}))))""")
        note("montage : export vidéo (.mov) déposé dans le Drive", info.get("ftyp") == "ftyp", **info)
    except Exception:  # noqa: BLE001
        note("montage : export vidéo (.mov) déposé dans le Drive", False, commande=str(exp)[:200])

    # Drive : « Ouvrir dans Montage vidéo » sur un son
    await page.goto(f"{BASE}/drive/")
    drv = None
    for _ in range(60):
        drv = next((f for f in page.frames if "/drive/inner.html" in f.url), None)
        if drv:
            break
        await asyncio.sleep(0.5)
    item = drv.locator(".cp-app-drive-element-row, .cp-app-drive-element").filter(has_text="son-test.wav").first
    await item.wait_for(state="visible", timeout=60000)
    await item.click(button="right")
    menu = drv.locator("a.cp-app-drive-context-openinfilmcraft").first
    try:
        await menu.wait_for(state="visible", timeout=10000)
    except Exception:  # noqa: BLE001
        note("montage : « Ouvrir dans Montage vidéo » au clic droit", False)
        return
    async with ctx.expect_page() as pinfo:
        await menu.click()
    newp = await pinfo.value
    f2 = await inner(newp, typ)
    c2 = f2.locator(".cp-creation-create button").first
    try:
        await c2.wait_for(state="visible", timeout=20000)
        await c2.click()
    except Exception:  # noqa: BLE001
        pass
    f2 = await inner(newp, typ)
    try:
        await f2.wait_for_function("() => APP.content && APP.content.craft && (APP.content.craft.media || []).length === 1 && APP.content.craft.rev >= 1", timeout=180000)
        ok = True
    except Exception:  # noqa: BLE001
        ok = False
    st = await f2.evaluate("() => ({rev: APP.content && APP.content.craft && APP.content.craft.rev, media: (APP.content && APP.content.craft && APP.content.craft.media || []).map(m => m.name)})")
    note("montage : « Ouvrir dans Montage vidéo » crée un projet avec ce son", ok, **st)
    await newp.screenshot(path=f"{OUT}/montage-3-ouvrir-avec.png")
    await newp.close()


async def new_pad(page, typ):
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001
        pass
    return await inner(page, typ)


async def reload_pad(page, typ, url):
    await page.goto("about:blank")
    await page.goto(url)
    fr = await inner(page, typ)
    await wait_app(fr)
    await asyncio.sleep(3)
    return fr


async def run_fig(ctx, page):
    typ = "figcraft"
    fr = await new_pad(page, typ)
    await wait_app(fr)
    banniere, trace = None, []
    for _ in range(20):
        st = await fr.evaluate("() => { const b = document.getElementById('cp-app-craft-banner'); return {d: b ? getComputedStyle(b).display : null, t: b ? b.textContent : null, key: APP.loadedKey, ready: APP.appReady}; }")
        trace.append(f"{st['d']}|{(st['t'] or '')[:12]}|{st['key']}")
        if st["d"] != "none" and st["t"]:
            banniere = st["t"]
            break
        await asyncio.sleep(0.5)
    if banniere is None:
        rapport["console"].append("[trace bandeau design] " + " ; ".join(trace[-8:]))
    note("design : document neuf, invitation à créer dans FigCraft", banniere is not None and "FigCraft" in banniere, bandeau=(banniere or "")[:90])
    b64 = base64.b64encode(open("/fixtures/glass-and-vectors.figcraft", "rb").read()).decode()
    await fr.evaluate("""(b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); } return APP.adoptFile('Maquette.figcraft', u); }""", b64)
    await wait_rev(fr, 1)
    url = page.url
    fr = await reload_pad(page, typ, url)
    pk = await fr.evaluate("() => APP.currentBytes ? APP.currentBytes[0] === 0x50 && APP.currentBytes[1] === 0x4b : false")
    note("design : maquette rechargée depuis le serveur (version 1)", pk)
    # Une vraie modification dans FigCraft, puis Ctrl+S (enregistrement confirmé)
    box = await fr.locator("#cp-app-craft-frame").bounding_box()
    await page.mouse.click(box["x"] + box["width"] * 0.55, box["y"] + box["height"] * 0.5)
    await asyncio.sleep(1)
    await page.keyboard.press("r")
    await page.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.45)
    await page.mouse.down()
    await page.mouse.move(box["x"] + box["width"] * 0.58, box["y"] + box["height"] * 0.55)
    await page.mouse.up()
    await asyncio.sleep(1)
    try:
        await fr.wait_for_function("() => APP.dirty", timeout=10000)
    except Exception:  # noqa: BLE001
        pass
    st = await ui_status(fr)
    prevenu = await page.evaluate("""() => { const e = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(e); return e.defaultPrevented; }""")
    note("design : modifié sans Ctrl+S, état « Ctrl+S » sous le titre et départ signalé",
         bool(st) and st[0] == "dirty" and prevenu, etat=st, depart_signale=prevenu)
    await page.keyboard.press("Control+s")
    try:
        await wait_rev(fr, 2, timeout=60)
        await fr.wait_for_function("() => APP.dirty === false", timeout=20000)
        ok = True
    except Exception:  # noqa: BLE001
        ok = False
    st = await fr.evaluate("() => ({rev: APP.content.craft.rev, dirty: APP.dirty, name: APP.content.craft.name})")
    note("design : modification + Ctrl+S → version 2, confirmée à FigCraft", ok, **st)
    await page.screenshot(path=f"{OUT}/design-1.png")


def entity_count(r):
    """Nombre d'entités d'un drawing.inspect, quelle que soit la forme de la réponse."""
    if isinstance(r, dict):
        for k in ("count", "entityCount", "entities"):
            v = r.get(k)
            if isinstance(v, int):
                return v
            if isinstance(v, list):
                return len(v)
        for v in r.values():
            if isinstance(v, dict):
                n = entity_count(v)
                if n:
                    return n
    if isinstance(r, list):
        return len(r)
    return 0


async def run_cad(ctx, page):
    typ = "cadcraft"
    fr = await new_pad(page, typ)
    await wait_rev(fr, 1, timeout=180)
    v1 = await fr.evaluate("() => ({name: APP.content.craft.name, rev: APP.content.craft.rev})")
    await asyncio.sleep(6)
    rev = await fr.evaluate("() => APP.content.craft.rev")
    note("DAO : version 1 (dessin vide .dxf) créée, sans version parasite", v1["name"].endswith(".dxf") and rev == 1, **v1)
    url = page.url
    for essai in range(30):
        try:
            await craft(fr, typ, "qsave")
            break
        except Exception:  # noqa: BLE001
            await asyncio.sleep(1)
    await wait_rev(fr, 2)
    note("DAO : qsave → version 2 (le dessin porte bien son nom)", True)
    fr = await reload_pad(page, typ, url)
    await asyncio.sleep(4)
    st = await fr.evaluate("() => ({rev: APP.content.craft.rev, dxf: APP.currentBytes ? new TextDecoder().decode(APP.currentBytes.slice(0, 200)).includes('SECTION') : false})")
    note("DAO : rouvert sans version parasite, fichier DXF", st["rev"] == 2 and st["dxf"], **st)
    b64 = base64.b64encode(open("/fixtures/apartment.dxf", "rb").read()).decode()
    await fr.evaluate("""(b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); } return APP.adoptFile('appartement.dxf', u); }""", b64)
    await wait_rev(fr, 3)
    # CADCraft lit et nomme le plan (afterOpen) en quelques secondes : on réessaie qsave
    for essai in range(30):
        try:
            await craft(fr, typ, "qsave")
            break
        except Exception:  # noqa: BLE001
            await asyncio.sleep(1)
    await wait_rev(fr, 4)
    st2 = await fr.evaluate("() => ({rev: APP.content.craft.rev, name: APP.content.craft.name})")
    note("DAO : plan importé puis enregistré sous son nom", st2["name"] == "appartement.dxf", **st2)
    await page.screenshot(path=f"{OUT}/dao-1.png")

    # Le cas signalé : un tracé sans Ctrl+S. Tant que la commande LINE est en cours,
    # l'autosave attend (elle l'interromprait) ; à la fin de la commande, il enregistre.
    await fr.wait_for_function("() => !APP.dirty && !APP.committing", timeout=30000)
    r0 = await fr.evaluate("() => APP.content.craft.rev")
    n0 = entity_count(await craft(fr, typ, "drawing.inspect", {}))
    box = await fr.locator("#cp-app-craft-frame").bounding_box()
    cx, cy = box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5
    await page.mouse.click(cx, cy)
    await page.keyboard.press("Escape")
    await page.keyboard.type("line")
    await page.keyboard.press("Enter")
    await asyncio.sleep(0.5)
    for dx, dy in ((-80, -40), (60, -60), (30, 50)):
        await page.mouse.click(cx + dx, cy + dy)
        await asyncio.sleep(0.4)
    active = await craft(fr, typ, "getvar", {"name": "CMDACTIVE"})
    try:
        await fr.wait_for_function("() => APP.dirty", timeout=10000)
        sale = True
    except Exception:  # noqa: BLE001
        sale = False
    await asyncio.sleep(10)
    r1 = await fr.evaluate("() => APP.content.craft.rev")
    active2 = await craft(fr, typ, "getvar", {"name": "CMDACTIVE"})
    st = await ui_status(fr)
    note("DAO : pendant un tracé, état « non enregistré » et l'autosave attend la fin de la commande",
         sale and r1 == r0 and bool(st) and st[0] == "dirty", cmdactive=active, cmdactive_apres=active2, rev=r1, etat=st)
    await page.screenshot(path=f"{OUT}/dao-2-trace.png")
    await page.keyboard.press("Escape")
    try:
        await wait_rev(fr, r0 + 1, timeout=60)
        await fr.wait_for_function("() => !APP.dirty && !APP.committing", timeout=30000)
        enr = True
    except Exception:  # noqa: BLE001
        enr = False
    fr = await reload_pad(page, typ, url)
    await asyncio.sleep(4)
    n1 = entity_count(await craft(fr, typ, "drawing.inspect", {}))
    note("DAO : tracé enregistré sans Ctrl+S à la fin de la commande, retrouvé au retour", enr and n1 > n0,
         entites_avant=n0, entites_apres=n1)


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
        ctx = await browser.new_context(viewport={"width": 1400, "height": 900}, locale="fr-FR", accept_downloads=True)

        def on_console(msg):
            if msg.type in ("error", "warning") or "CRAFT" in msg.text:
                rapport["console"].append(f"[{msg.type}] {msg.text[:400]}")

        def on_pageerror(err):
            rapport["console"].append(f"[pageerror] {str(err)[:600]}")

        def hook(p):
            p.on("console", on_console)
            p.on("pageerror", on_pageerror)
        ctx.on("page", hook)
        page = await ctx.new_page()
        try:
            await register(page)
            for typ in TYPES:
                try:
                    if typ == "pdfcraft":
                        await run_pdf(ctx, page)
                    elif typ == "ouvrir":
                        await run_open_with(ctx, page)
                    elif typ == "filmcraft":
                        await run_film(ctx, page)
                    elif typ == "figcraft":
                        await run_fig(ctx, page)
                    elif typ == "cadcraft":
                        await run_cad(ctx, page)
                    elif typ == "autosave":
                        await run_autosave(ctx, page)
                    elif typ == "collab":
                        await run_collab(browser, page)
                    else:
                        await run_type(ctx, page, typ)
                except Exception as exc:  # noqa: BLE001
                    etat = None
                    try:
                        fr = await inner(page, typ, timeout=5)
                        etat = await fr.evaluate("""() => window.APP ? JSON.stringify({
                            appReady: APP.appReady, loadedKey: APP.loadedKey, started: APP.started,
                            committing: APP.committing, dirty: APP.dirty, currentName: APP.currentName,
                            content: APP.content, frameSrc: document.getElementById('cp-app-craft-frame') && document.getElementById('cp-app-craft-frame').src
                        }).slice(0, 1500) : 'pas de APP'""")
                    except Exception as exc2:  # noqa: BLE001
                        etat = repr(exc2)[:200]
                    note(f"{typ} : exception", False, erreur=repr(exc)[:400], etat=etat)
                    await page.screenshot(path=f"{OUT}/{typ}-exception.png")
        finally:
            with open(f"{OUT}/rapport-e2e.json", "w") as fh:
                json.dump(rapport, fh, indent=1, ensure_ascii=False)
            await browser.close()
    ok = sum(1 for e in rapport["etapes"] if e["ok"])
    print(f"\n{ok}/{len(rapport['etapes'])} étapes réussies")


asyncio.run(main())
