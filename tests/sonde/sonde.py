# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Sonde du pont hôte des apps Craft (WordCraft, GridCraft, DeckCraft).

Lance chaque app dans une iframe ?host=parent, la rend « modifiée », demande
file.save, rouvre le fichier enregistré dans une instance neuve et relève :
noms rendus, drapeau saveAs, messages dirty, commandes disponibles.

Usage (dans l'image Playwright) :
    python3 sonde.py http://127.0.0.1:8770 /sortie
"""
import asyncio
import base64
import json
import sys
import time

from playwright.async_api import async_playwright

BASE = sys.argv[1]
OUT = sys.argv[2]
APPS = sys.argv[3].split(",") if len(sys.argv) > 3 else ["wordcraft", "gridcraft", "deckcraft"]


async def wait_for(page, js, timeout=240):
    t0 = time.time()
    while time.time() - t0 < timeout:
        val = await page.evaluate(js)
        if val:
            return val
        await asyncio.sleep(0.5)
    raise TimeoutError(js)


async def ready(page, app):
    t0 = time.time()
    ev = await wait_for(
        page,
        f"window.__log.find(e => e.type === '{app}:ready' || e.type === '{app}:failed')",
    )
    return ev, round(time.time() - t0, 1)


async def make_dirty(page):
    box = await page.locator("#f").bounding_box()
    await page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    await asyncio.sleep(1)
    await page.keyboard.type("Bonjour CryptPad", delay=40)
    await page.keyboard.press("Enter")
    await asyncio.sleep(2)


async def save(page, app, before):
    try:
        await page.evaluate("api().execute('file.save')")
    except Exception as exc:  # noqa: BLE001 - on veut l'erreur brute
        return {"erreur": str(exc)}
    await wait_for(page, f"window.__saves.length > {before}", timeout=60)
    return await page.evaluate("lastSave()")


async def run_app(browser, app):
    rep = {"app": app}
    ctx = await browser.new_context(viewport={"width": 1400, "height": 900})
    page = await ctx.new_page()
    page.on("console", lambda m: rep.setdefault("console", []).append(m.text[:300]) if m.type in ("error", "warning") else None)
    await page.goto(f"{BASE}/hote.html?app={app}")
    ev, dt = await ready(page, app)
    rep["ready"] = ev
    rep["ready_s"] = dt
    if ev["type"].endswith(":failed"):
        await page.screenshot(path=f"{OUT}/{app}-echec.png")
        return rep
    await asyncio.sleep(3)
    await page.screenshot(path=f"{OUT}/{app}-1-vierge.png")
    try:
        cmds = await page.evaluate("api().commands()")
        with open(f"{OUT}/{app}-commandes.json", "w") as fh:
            json.dump(cmds, fh, indent=1, ensure_ascii=False)
        ids = [c.get("id") if isinstance(c, dict) else c for c in (cmds if isinstance(cmds, list) else cmds.get("commands", []))]
        rep["nb_commandes"] = len(ids)
        rep["commandes_file"] = sorted(i for i in ids if isinstance(i, str) and (i.startswith("file.") or "read" in i.lower() or "protect" in i.lower() or "restrict" in i.lower()))
    except Exception as exc:  # noqa: BLE001
        rep["commandes_erreur"] = str(exc)

    await make_dirty(page)
    rep["log_apres_saisie"] = await page.evaluate("window.__log.filter(e => !e.type.endsWith(':ready'))")
    await page.screenshot(path=f"{OUT}/{app}-2-saisie.png")

    s1 = await save(page, app, 0)
    if s1 and "b64" in s1:
        raw = base64.b64decode(s1["b64"])
        rep["save1"] = {"name": s1["name"], "saveAs": s1["saveAs"], "taille": len(raw), "zip": raw[:2] == b"PK"}
        with open(f"{OUT}/{app}-save1-{s1['name']}", "wb") as fh:
            fh.write(raw)
    else:
        rep["save1"] = s1
        return rep
    rep["log_apres_save1"] = await page.evaluate("window.__log.slice(-4)")

    # Instance neuve, ouverture du fichier enregistré
    await page.goto(f"{BASE}/hote.html?app={app}")
    await ready(page, app)
    await asyncio.sleep(2)
    t0 = time.time()
    await page.evaluate("([n, b]) => sendOpen(n, b)", [s1["name"], s1["b64"]])
    await asyncio.sleep(4)
    rep["ouverture_s"] = round(time.time() - t0, 1)
    try:
        doc = await page.evaluate("api().docInspect()")
        txt = json.dumps(doc, ensure_ascii=False)
        rep["texte_retrouve"] = "Bonjour CryptPad" in txt
        rep["docInspect_extrait"] = txt[:600]
    except Exception as exc:  # noqa: BLE001
        rep["docInspect_erreur"] = str(exc)
    await page.screenshot(path=f"{OUT}/{app}-3-rouvert.png")
    rep["log_apres_open"] = await page.evaluate("window.__log.filter(e => !e.type.endsWith(':ready'))")
    s2 = await save(page, app, 0)
    if s2 and "b64" in s2:
        rep["save2"] = {"name": s2["name"], "saveAs": s2["saveAs"], "taille": len(base64.b64decode(s2["b64"]))}
    else:
        rep["save2"] = s2
    await ctx.close()
    return rep


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
        rapport = []
        for app in APPS:
            try:
                rapport.append(await run_app(browser, app))
            except Exception as exc:  # noqa: BLE001
                rapport.append({"app": app, "exception": repr(exc)})
            with open(f"{OUT}/rapport.json", "w") as fh:
                json.dump(rapport, fh, indent=1, ensure_ascii=False)
        await browser.close()
    print(json.dumps(rapport, indent=1, ensure_ascii=False))


asyncio.run(main())
