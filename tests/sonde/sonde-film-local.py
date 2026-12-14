# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Sonde : import local de FilmCraft (sélecteur de fichiers du navigateur), files(), readFile()."""
import asyncio, base64, json, sys, time, struct, zlib
from playwright.async_api import async_playwright
BASE, OUT = sys.argv[1], sys.argv[2]


def png(w=64, h=36):
    raw = b"".join(b"\x00" + bytes([10, 120, 200]) * w for _ in range(h))
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


async def main():
    rep = {}
    open("/tmp/local-test.png", "wb").write(png())
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
        page = await (await b.new_context(viewport={"width": 1500, "height": 950})).new_page()
        await page.goto(f"{BASE}/hote.html?app=filmcraft")
        t0 = time.time()
        while time.time() - t0 < 90 and not await page.evaluate("window.__log.some(e => e.type === 'filmcraft:ready')"):
            await asyncio.sleep(0.5)
        await asyncio.sleep(2)
        frame = page.frame_locator("#f")
        fr = [f for f in page.frames if "filmcraft/index.html" in f.url][0]
        box = await page.locator("#f").bounding_box()
        await page.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
        await asyncio.sleep(1)
        try:
            async with page.expect_file_chooser(timeout=8000) as fc:
                await page.keyboard.press("Control+i")
            chooser = await fc.value
            rep["ctrl_i_multiple"] = chooser.is_multiple()
            await chooser.set_files("/tmp/local-test.png")
            rep["ctrl_i"] = "sélecteur ouvert par Ctrl+I, fichier donné"
        except Exception as e:  # noqa: BLE001
            rep["ctrl_i"] = "pas de sélecteur : " + str(e)[:100]
        await asyncio.sleep(4)
        # Repli : import par le pont (comme l'intégration), pour tester readFile
        await page.evaluate("([n, b]) => sendOpen(n, b)", ["pont-test.png", base64.b64encode(png()).decode()])
        await asyncio.sleep(4)
        for cmd in ():
            try:
                async with page.expect_file_chooser(timeout=8000) as fc:
                    await fr.evaluate(f"() => {{ window.filmcraft.execute('{cmd}', {{}}).catch(e => window.__err = String(e)); }}")
                chooser = await fc.value
                await chooser.set_files("/tmp/local-test.png")
                rep[cmd] = "sélecteur ouvert, fichier donné"
                break
            except Exception as e:  # noqa: BLE001
                rep[cmd] = "pas de sélecteur : " + str(e)[:120] + " | " + str(await fr.evaluate("() => window.__err || null"))
        await asyncio.sleep(4)
        rep["files"] = await fr.evaluate("() => window.filmcraft.files()")
        rep["inspect"] = await fr.evaluate("() => window.filmcraft.execute('project.inspect')")
        try:
            r = await fr.evaluate("""async () => { const fs = window.filmcraft.files(); const p = fs.length ? fs[0].path : null;
                if (!p) return null; const d = await window.filmcraft.readFile(p);
                return {path: p, type: Object.prototype.toString.call(d), len: d && (d.byteLength || d.length), debut: d && d.slice ? Array.from(new Uint8Array(d.buffer || d).slice(0, 4)) : null}; }""")
            rep["readFile"] = r
        except Exception as e:  # noqa: BLE001
            rep["readFile"] = str(e)[:200]
        rep["importFiles_src"] = await fr.evaluate("() => String(window.filmcraft.importFiles).slice(0, 300)")
        rep["readFile_src"] = await fr.evaluate("() => String(window.filmcraft.readFile).slice(0, 300)")
        await page.screenshot(path=f"{OUT}/film-local.png")
        await b.close()
    for k, v in rep.items():
        print(k, "=>", json.dumps(v, ensure_ascii=False, default=str)[:500])

asyncio.run(main())
