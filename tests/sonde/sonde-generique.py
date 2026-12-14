# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Sonde générique : pour chaque app Craft, le pont hôte répond-il, et que rend
un premier enregistrement (nom, format, saveAs) ?

    python3 sonde-generique.py http://127.0.0.1:8770 /sortie app1,app2,...
"""
import asyncio
import base64
import json
import sys
import time

from playwright.async_api import async_playwright

BASE, OUT, APPS = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
INTERESSANT = ("file.", "import", "media.", "export", "read", "view.read", "protect")


async def poll(page, js, timeout):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = await page.evaluate(js)
        if v:
            return v
        await asyncio.sleep(0.5)
    return None


async def try_save(page, n_before, cmd, params=None):
    try:
        await page.evaluate("([c, p]) => api().execute(c, p)", [cmd, params or {}])
    except Exception as exc:  # noqa: BLE001
        return {"cmd": cmd, "erreur": str(exc).split("\n")[0][:200]}
    s = await poll(page, f"window.__saves.length > {n_before} && lastSave()", 30)
    if not s:
        return {"cmd": cmd, "erreur": "aucun message save en 30 s"}
    raw = base64.b64decode(s["b64"])
    return {"cmd": cmd, "name": s["name"], "saveAs": s["saveAs"], "taille": len(raw), "magic": raw[:4].hex()}


async def run(browser, app):
    rep = {"app": app}
    ctx = await browser.new_context(viewport={"width": 1400, "height": 900})
    page = await ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)[:200]))
    t0 = time.time()
    await page.goto(f"{BASE}/hote.html?app={app}")
    ev = await poll(page, f"window.__log.find(e => e.type === '{app}:ready' || e.type === '{app}:failed')", 90)
    rep["ready"] = ev
    rep["ready_s"] = round(time.time() - t0, 1)
    await asyncio.sleep(3)
    await page.screenshot(path=f"{OUT}/{app}-demarrage.png")
    rep["api"] = await page.evaluate("!!(api() && api().execute)")
    if rep["api"]:
        try:
            cmds = await page.evaluate("api().commands()")
            lst = cmds if isinstance(cmds, list) else cmds.get("commands", [])
            with open(f"{OUT}/{app}-commandes.json", "w") as fh:
                json.dump(lst, fh, indent=1, ensure_ascii=False)
            ids = [c.get("id") for c in lst if isinstance(c, dict)]
            rep["nb_commandes"] = len(ids)
            rep["commandes"] = sorted(i for i in ids if i and i.startswith(INTERESSANT))[:60]
        except Exception as exc:  # noqa: BLE001
            rep["commandes_erreur"] = str(exc)[:200]
    if ev and ev.get("type", "").endswith(":ready") and rep["api"]:
        s = await try_save(page, 0, "file.save")
        if "erreur" in s:
            rep["save_direct"] = s
            await page.evaluate("api().execute('file.new', {}).catch(() => {})")
            await asyncio.sleep(2)
            s = await try_save(page, 0, "file.save")
        rep["premier_save"] = s
    rep["messages"] = await page.evaluate("window.__log.map(e => e.type + (e.name ? ' ' + e.name : '') + (e.dirty !== undefined ? ' dirty=' + e.dirty : ''))")
    rep["erreurs_console"] = errs[:8]
    await ctx.close()
    return rep


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
        out = []
        for app in APPS:
            try:
                out.append(await run(browser, app))
            except Exception as exc:  # noqa: BLE001
                out.append({"app": app, "exception": repr(exc)[:300]})
            with open(f"{OUT}/rapport-generique.json", "w") as fh:
                json.dump(out, fh, indent=1, ensure_ascii=False)
        await browser.close()
    for r in out:
        print(json.dumps({k: v for k, v in r.items() if k not in ("commandes",)}, ensure_ascii=False)[:900])


asyncio.run(main())
