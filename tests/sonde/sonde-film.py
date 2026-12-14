# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Sonde FilmCraft : projet, médias importés par le pont hôte, réouverture, export.

    python3 sonde-film.py http://127.0.0.1:8770 /sortie
"""
import asyncio
import base64
import json
import math
import struct
import sys
import time
import zlib

from playwright.async_api import async_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
APP = "filmcraft"


def png(w=320, h=180):
    raw = b"".join(b"\x00" + b"".join(bytes([x * 255 // w, y * 255 // h, 160]) for x in range(w))
                   for y in range(h))
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) +
            chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def wav(seconds=2, rate=48000):
    frames = b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / rate))) for i in range(seconds * rate))
    return (b"RIFF" + struct.pack("<I", 36 + len(frames)) + b"WAVEfmt " +
            struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", len(frames)) + frames)


async def poll(page, js, timeout=60, arg=None):
    t0 = time.time()
    while time.time() - t0 < timeout:
        v = await page.evaluate(js, arg) if arg is not None else await page.evaluate(js)
        if v:
            return v
        await asyncio.sleep(0.5)
    return None


async def ex(page, cmd, params=None):
    try:
        return await page.evaluate("([c, p]) => api().execute(c, p)", [cmd, params or {}])
    except Exception as e:  # noqa: BLE001
        return {"ERREUR": str(e).split("\n")[0][:300]}


async def send(page, name, data):
    await page.evaluate("([n, b]) => sendOpen(n, b)", [name, base64.b64encode(data).decode()])


async def fresh(page):
    await page.goto(f"{BASE}/hote.html?app={APP}")
    await poll(page, f"window.__log.find(e => e.type === '{APP}:ready')", 90)
    await asyncio.sleep(2)


async def main():
    rep = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
        page = await (await b.new_context(viewport={"width": 1500, "height": 950})).new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" else None)

        await fresh(page)
        rep["api_keys"] = await page.evaluate("Object.keys(api() || {}).filter(k => typeof api()[k] === 'function')")
        rep["inspect_0"] = await ex(page, "project.inspect")
        # 1. Médias par le pont
        await send(page, "image-test.png", png())
        await asyncio.sleep(4)
        await send(page, "son-test.wav", wav())
        await asyncio.sleep(4)
        rep["inspect_1"] = await ex(page, "project.inspect")
        try:
            rep["files_1"] = await page.evaluate("api().files ? api().files() : 'pas de files()'")
        except Exception as e:  # noqa: BLE001
            rep["files_1"] = str(e)[:200]
        await page.screenshot(path=f"{OUT}/film-1-import.png")
        # 2. Séquence et enregistrement du projet
        items = rep["inspect_1"].get("items") if isinstance(rep["inspect_1"], dict) else None
        rep["newSeq"] = await ex(page, "file.newSequenceFromClip", {})
        n0 = await page.evaluate("window.__saves.length")
        rep["saveAs"] = await ex(page, "file.saveAs", {"path": "Essai.fcproj"})
        s = await poll(page, f"window.__saves.length > {n0} && lastSave()", 30)
        if s:
            raw = base64.b64decode(s["b64"])
            rep["save"] = {"name": s["name"], "saveAs": s["saveAs"], "taille": len(raw)}
            with open(f"{OUT}/Essai.fcproj", "wb") as fh:
                fh.write(raw)
            try:
                j = json.loads(raw)
                txt = json.dumps(j)
                import re
                rep["chemins_medias"] = sorted(set(re.findall(r'"path": "([^"]+)"', txt)))[:20]
            except Exception as e:  # noqa: BLE001
                rep["json_err"] = str(e)
            fcproj = raw
        else:
            rep["save"] = "aucun"
            fcproj = None
        # 3. Export vidéo : plusieurs chemins
        items = [c["item"] for c in rep["inspect_1"]["root"]["children"]]
        rep["seq"] = await ex(page, "file.newSequenceFromClip", {"items": items[:1]})
        await asyncio.sleep(2)
        for cmd, params in (("file.exportMedia", {"path": "a.mov", "format": "mjpeg"}),
                            ("file.exportMedia", {"path": "b.mov", "format": "prores"}),
                            ("file.exportMedia", {"path": "c.mxf", "format": "dnxhr"}),
                            ("file.exportMedia", {"path": "d.mp4", "format": "hevc"}),
                            ("file.exportMedia", {"path": "e.wav", "format": "wav"}),
                            ("file.exportMedia", {"path": "f.mp3", "format": "mp3"}),
                            ("file.exportMedia", {"path": "g.m4a", "format": "aac"}),
                            ("file.exportMedia", {"path": "h.gif", "format": "gif", "width": 640})):
            n1 = await page.evaluate("window.__saves.length")
            r = await ex(page, cmd, params)
            s2 = await poll(page, f"window.__saves.length > {n1} && lastSave()", 90)
            key = cmd + ":" + params["path"]
            if s2:
                raw2 = base64.b64decode(s2["b64"])
                rep[key] = {"retour": str(r)[:150], "name": s2["name"], "taille": len(raw2), "debut": raw2[:12].hex()}
            else:
                rep[key] = {"retour": str(r)[:300], "save": None}
                if "queue" in cmd:
                    rep["queue_list"] = await ex(page, "export.queue.list")
        # 4. Réouverture : médias d'abord, puis le projet
        if fcproj:
            await fresh(page)
            await send(page, "image-test.png", png())
            await asyncio.sleep(3)
            await send(page, "son-test.wav", wav())
            await asyncio.sleep(3)
            await send(page, "Essai.fcproj", fcproj)
            await asyncio.sleep(5)
            rep["missing_A"] = await ex(page, "media.findMissing")
            rep["inspect_A"] = await ex(page, "project.inspect")
            rep["close_others"] = await ex(page, "file.closeAllOtherProjects")
            await asyncio.sleep(2)
            rep["inspect_A2"] = await ex(page, "project.inspect")
            await page.screenshot(path=f"{OUT}/film-2-reouvert-medias-avant.png")
            # 5. Réouverture : projet seul (contrôle)
            await fresh(page)
            await send(page, "Essai.fcproj", fcproj)
            await asyncio.sleep(5)
            rep["missing_B"] = await ex(page, "media.findMissing")
            await page.screenshot(path=f"{OUT}/film-3-projet-seul.png")
        rep["erreurs"] = errs[:10]
        await b.close()
    with open(f"{OUT}/rapport-film.json", "w") as fh:
        json.dump(rep, fh, indent=1, ensure_ascii=False, default=str)
    for k, v in rep.items():
        print(k, "=>", json.dumps(v, ensure_ascii=False, default=str)[:700])


asyncio.run(main())
