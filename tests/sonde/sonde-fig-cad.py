# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Sonde FigCraft (enregistrements confirmés) et CADCraft (commandes de type AutoCAD).

    python3 sonde-fig-cad.py http://127.0.0.1:8770 /sortie /fixtures
"""
import asyncio
import base64
import json
import sys
import time

from playwright.async_api import async_playwright

BASE, OUT, FIX = sys.argv[1], sys.argv[2], sys.argv[3]


async def poll(page, js, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = await page.evaluate(js)
        if v:
            return v
        await asyncio.sleep(0.5)
    return None


async def ex(page, cmd, params=None):
    try:
        return await page.evaluate("([c, p]) => api().execute(c, p)", [cmd, params or {}])
    except Exception as e:  # noqa: BLE001
        return {"ERREUR": str(e).split("\n")[0][:300]}


async def fresh(page, app, extra=""):
    await page.goto(f"{BASE}/hote.html?app={app}&extra={extra}")
    ev = await poll(page, f"window.__log.find(e => e.type === '{app}:ready' || e.type === '{app}:failed')", 90)
    await asyncio.sleep(2)
    return ev


async def send(page, name, data):
    await page.evaluate("([n, b]) => sendOpen(n, b)", [name, base64.b64encode(data).decode()])


async def last_save(page, n0, timeout=40):
    s = await poll(page, f"window.__saves.length > {n0} && lastSave()", timeout)
    if not s:
        return None
    raw = base64.b64decode(s["b64"])
    log = await page.evaluate("window.__log.filter(e => e.type.endsWith(':save')).slice(-1)[0]")
    return {"name": s["name"], "saveAs": s["saveAs"], "taille": len(raw), "debut": raw[:8].hex(), "id": (log or {}).get("id")}, raw


async def main():
    rep = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
        page = await (await b.new_context(viewport={"width": 1500, "height": 950})).new_page()

        # ---------------- FigCraft
        rep["fig_ready"] = await fresh(page, "figcraft", "%26save%3Dmanaged")
        rep["fig_api"] = await page.evaluate("!!(api() && api().execute)")
        await page.screenshot(path=f"{OUT}/fig-1-accueil.png")
        fig = open(f"{FIX}/glass-and-vectors.figcraft", "rb").read()
        await send(page, "Maquette.figcraft", fig)
        await asyncio.sleep(5)
        await page.screenshot(path=f"{OUT}/fig-2-ouvert.png")
        box = await page.locator("#f").bounding_box()
        await page.mouse.click(box["x"] + box["width"] * 0.55, box["y"] + box["height"] * 0.5)
        await asyncio.sleep(1)
        await page.keyboard.press("r")  # outil rectangle
        await page.mouse.move(box["x"] + 600, box["y"] + 400)
        await page.mouse.down()
        await page.mouse.move(box["x"] + 700, box["y"] + 480)
        await page.mouse.up()
        await asyncio.sleep(1)
        rep["fig_dirty"] = await page.evaluate("window.__log.filter(e => e.type === 'figcraft:dirty').map(e => e.dirty)")
        n0 = await page.evaluate("window.__saves.length")
        await page.keyboard.press("Control+s")
        r = await last_save(page, n0)
        rep["fig_save"] = r[0] if r else None
        if r and r[0].get("id"):
            await page.evaluate("(id) => document.getElementById('f').contentWindow.postMessage({type: 'figcraft:saved', id}, location.origin)", r[0]["id"])
            await asyncio.sleep(2)
        rep["fig_log"] = await page.evaluate("window.__log.map(e => e.type + (e.name ? ' ' + e.name : '') + (e.id ? ' id=' + e.id : '') + (e.dirty !== undefined ? ' dirty=' + e.dirty : ''))")
        await page.screenshot(path=f"{OUT}/fig-3-enregistre.png")

        # ---------------- CADCraft
        rep["cad_ready"] = await fresh(page, "cadcraft")
        rep["cad_new"] = await ex(page, "new", {"template": "."})
        await asyncio.sleep(2)
        n0 = await page.evaluate("window.__saves.length")
        rep["cad_saveas"] = await ex(page, "saveas", {"path": "Plan.dxf"})
        r = await last_save(page, n0)
        rep["cad_saveas_msg"] = r[0] if r else None
        exp = await ex(page, "export", {"format": "dxf"})
        rep["cad_export"] = {k: (v if k != "data" else f"{len(v)} car. base64") for k, v in exp.items()} if isinstance(exp, dict) else exp
        # Réouverture d'un plan et qsave
        await fresh(page, "cadcraft")
        await send(page, "Appartement.dxf", open(f"{FIX}/apartment.dxf", "rb").read())
        await asyncio.sleep(4)
        await page.screenshot(path=f"{OUT}/cad-1-ouvert.png")
        n0 = await page.evaluate("window.__saves.length")
        rep["cad_qsave"] = await ex(page, "qsave")
        r = await last_save(page, n0)
        rep["cad_qsave_msg"] = r[0] if r else None
        rep["cad_log"] = await page.evaluate("window.__log.map(e => e.type + (e.name ? ' ' + e.name : '') + (e.dirty !== undefined ? ' dirty=' + e.dirty : ''))")
        await b.close()
    with open(f"{OUT}/rapport-fig-cad.json", "w") as fh:
        json.dump(rep, fh, indent=1, ensure_ascii=False, default=str)
    for k, v in rep.items():
        print(k, "=>", json.dumps(v, ensure_ascii=False, default=str)[:500])


asyncio.run(main())
