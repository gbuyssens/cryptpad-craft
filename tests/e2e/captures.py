# SPDX-FileCopyrightText: 2026 Guyliano Buyssens <contact@gbuyssens.pro>
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Captures d'écran du README, prises dans une instance CryptPad jetable, en anglais,
avec un contenu de démonstration pour chaque app.

    SCRIPT=captures.py tests/e2e/lancer.sh <image cryptpad-craft>

Les images arrivent dans tests/e2e/sortie/ ; on recopie celles retenues dans docs/images/.
"""
import asyncio
import base64
import json
import math
import struct
import sys
import time

from playwright.async_api import async_playwright

BASE = sys.argv[1].rstrip("/")
OUT = sys.argv[2]
SANDBOX = BASE.replace(":3000", ":3001")
ALL = ["document", "spreadsheet", "presentation", "pdf", "video", "design", "cad", "drive"]
ASKED = sys.argv[3].split(",") if len(sys.argv) > 3 else ALL
ONLY = ASKED if set(ASKED) <= set(ALL) else ALL  # la liste par défaut de lancer.sh (types de l'e2e) vaut « tout »
CRAFT = {"doc": "wordcraft", "sheet": "gridcraft", "presentation": "deckcraft", "pdfcraft": "pdfcraft",
         "filmcraft": "filmcraft", "figcraft": "figcraft", "cadcraft": "cadcraft"}
VIEWPORT = {"width": 1440, "height": 900}
journal = []

# Masqués sur les captures : liste des participants (en bas de page) et bandeaux d'information
CSS = """
.cp-toolbar-userlist-drawer { display: none !important; }
#cp-app-craft-banner { display: none !important; }
"""


def log(*args):
    line = " ".join(str(a) for a in args)
    journal.append(line)
    print(line, flush=True)


async def inner(page, typ, timeout=90):
    t0 = time.time()
    while time.time() - t0 < timeout:
        for f in page.frames:
            if f.url.startswith(f"{SANDBOX}/{typ}/inner.html"):
                return f
        await asyncio.sleep(0.5)
    raise TimeoutError(f"cadre interne {typ}")


async def frame_of(page, part, timeout=90):
    t0 = time.time()
    while time.time() - t0 < timeout:
        f = next((f for f in page.frames if part in f.url), None)
        if f:
            return f
        await asyncio.sleep(0.5)
    raise TimeoutError(part)


async def craft(fr, typ, cmd, params=None):
    return await fr.evaluate(
        """([app, cmd, params]) => document.getElementById('cp-app-craft-frame')
              .contentWindow[app].execute(cmd, params)""",
        [CRAFT[typ], cmd, params or {}],
    )


async def wait_app(fr, timeout=240):
    await fr.wait_for_function("() => window.APP && APP.appReady && APP.docOpen", timeout=timeout * 1000)


async def wait_rev(fr, minimum, timeout=240):
    await fr.wait_for_function(
        "(m) => window.APP && APP.content && APP.content.craft && APP.content.craft.rev >= m && !APP.committing",
        arg=minimum, timeout=timeout * 1000)


async def new_pad(page, typ, title):
    await page.goto(f"{BASE}/{typ}/")
    fr = await inner(page, typ)
    create = fr.locator(".cp-creation-create button").first
    try:
        await create.wait_for(state="visible", timeout=30000)
        await create.click()
    except Exception:  # noqa: BLE001 - pas d'écran de création
        pass
    fr = await inner(page, typ)
    await fr.add_style_tag(content=CSS)
    await rename(fr, typ, title)
    return fr


async def rename(fr, typ, title):
    """Renomme le pad par la barre d'outils de CryptPad, en vérifiant que le titre est pris."""
    for essai in range(5):
        try:
            await fr.locator(".cp-toolbar-title-edit").first.click(timeout=20000)
            field = fr.locator(".cp-toolbar-title-hoverable input").first
            await field.fill(title)
            await field.press("Enter")
            await asyncio.sleep(1)
            if await field.is_visible():
                await fr.locator(".cp-toolbar-title-save").first.click(timeout=5000)
                await asyncio.sleep(1)
            shown = await fr.locator(".cp-toolbar-title-value").first.inner_text()
            if shown.strip() == title and not await field.is_visible():
                return
            log("titre", typ, "essai", essai, "affiché :", shown)
        except Exception as exc:  # noqa: BLE001
            log("titre", typ, repr(exc)[:160])
        await asyncio.sleep(2)


async def shot(page, name):
    await page.mouse.move(VIEWPORT["width"] - 2, VIEWPORT["height"] - 2)
    await page.screenshot(path=f"{OUT}/{name}.png")
    log("capture", name)


def to_js_bytes(data):
    return base64.b64encode(data).decode()


ADOPT_JS = """([b64, name]) => { const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); } return APP.adoptFile(name, u); }"""

UPLOAD_JS = """([b64, name, mime]) => new Promise((resolve) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) { u[i] = bin.charCodeAt(i); }
    const common = APP.framework._.sfCommon;
    const fm = common.createFileManager({ noHandlers: true,
        onUploaded: (ev, data) => { if (ev && ev.callback) { ev.callback(data); } } });
    const blob = new Blob([u], { type: mime }); blob.name = name;
    fm.handleFile(blob, { callback: (data) => resolve(data && data.url) }, { name: name, owned: true });
})"""


# ---------------------------------------------------------------- contenus fabriqués

SCENE = """<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient></defs>
<rect width="1280" height="720" fill="url(#s)"/>
<circle cx="{sx}" cy="{sy}" r="70" fill="{sun}" opacity=".95"/>
<path d="M0 520 L220 300 L380 450 L560 230 L760 470 L930 330 L1280 560 L1280 720 L0 720Z" fill="{m1}"/>
<path d="M0 600 L180 470 L360 580 L620 420 L860 600 L1060 480 L1280 620 L1280 720 L0 720Z" fill="{m2}"/>
<text x="80" y="140" font-family="DejaVu Sans, sans-serif" font-size="64" font-weight="700" fill="#fff">{title}</text>
</svg>"""

SCENES = [
    ("Dawn.png", dict(c1="#1e2a78", c2="#f6a96b", sun="#ffd38a", sx=980, sy=470, m1="#3b2f63", m2="#241b3d", title="Day 1 · Dawn")),
    ("Summit.png", dict(c1="#2b8fd6", c2="#bfe6ff", sun="#fff4c2", sx=1050, sy=150, m1="#3d6e8c", m2="#1f4a5e", title="Day 2 · Summit")),
    ("Dusk.png", dict(c1="#3a1c71", c2="#ff7a59", sun="#ffb36b", sx=300, sy=520, m1="#4a2550", m2="#2a1430", title="Day 3 · Dusk")),
]

NEWSLETTER = """<html><head><style>
@page { size: A4; margin: 0; }
body { margin: 0; font-family: 'DejaVu Sans', sans-serif; color: #1d2433; }
.hero { background: linear-gradient(135deg, #3b5bdb, #9c36b5); color: #fff; padding: 56px 56px 40px; }
.hero h1 { font-size: 40px; margin: 0 0 8px; } .hero p { margin: 0; font-size: 16px; opacity: .9; }
.body { padding: 36px 56px; display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
h2 { font-size: 19px; color: #3b5bdb; margin: 0 0 8px; } p { font-size: 13px; line-height: 1.55; margin: 0; }
.card { background: #f3f5fb; border-radius: 12px; padding: 18px 20px; }
.stats { display: flex; gap: 16px; margin: 0 56px; }
.stat { flex: 1; border: 2px solid #e4e8f5; border-radius: 12px; padding: 14px; text-align: center; }
.stat b { display: block; font-size: 28px; color: #9c36b5; } .stat span { font-size: 12px; color: #5c667a; }
footer { position: absolute; bottom: 30px; left: 56px; right: 56px; font-size: 11px; color: #8a93a6;
  border-top: 1px solid #e4e8f5; padding-top: 10px; }
</style></head><body>
<div class="hero"><h1>Spring Newsletter</h1><p>Riverside Community Garden · April 2027</p></div>
<div class="body">
 <div><h2>A season of growth</h2><p>Thirty-two plots are now in use, twelve of them by new members.
 The greenhouse repairs are finished and the first seedlings went out last weekend.</p></div>
 <div><h2>Workshops</h2><p>Composting basics on Saturday mornings, seed saving in May and a
 pruning walk-through in June. Everyone is welcome, tools are provided.</p></div>
 <div class="card"><h2>Water schedule</h2><p>Plots 1 to 16 water on even days, 17 to 32 on odd
 days. Please close the rain barrels after use.</p></div>
 <div class="card"><h2>Harvest share</h2><p>Bring any surplus to the shed on Fridays: it goes to
 the neighbourhood food pantry.</p></div>
</div>
<div class="stats"><div class="stat"><b>32</b><span>plots in use</span></div>
<div class="stat"><b>140&nbsp;kg</b><span>food shared</span></div>
<div class="stat"><b>9</b><span>workshops planned</span></div></div>
<footer>Sample document generated for the cryptpad-craft screenshots.</footer>
</body></html>"""


def chord_wav(seconds=12, rate=44100):
    """Arpège doux (do, mi, sol, si) pour la piste audio du montage."""
    notes = [261.63, 329.63, 392.0, 493.88]
    frames = bytearray()
    for i in range(seconds * rate):
        t = i / rate
        n = notes[int(t * 2) % 4]
        env = math.exp(-3 * ((t * 2) % 1))
        v = 0.25 * env * (math.sin(2 * math.pi * n * t) + 0.4 * math.sin(4 * math.pi * n * t))
        frames += struct.pack("<h", int(v * 32767))
    return (b"RIFF" + struct.pack("<I", 36 + len(frames)) + b"WAVEfmt " +
            struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", len(frames)) + bytes(frames))


async def make_assets(browser):
    pg = await browser.new_page(viewport={"width": 1280, "height": 720})
    images = {}
    for name, vals in SCENES:
        await pg.set_content(f"<body style='margin:0'>{SCENE.format(**vals)}</body>")
        images[name] = await pg.screenshot(clip={"x": 0, "y": 0, "width": 1280, "height": 720})
    await pg.set_content(NEWSLETTER)
    pdf = await pg.pdf(format="A4", print_background=True)
    await pg.close()
    return images, pdf


# ---------------------------------------------------------------- scénarios

async def register(page):
    await page.goto(f"{BASE}/register/")
    await page.fill("#username", "alex")
    await page.fill("#password", "demo-" + base64.b32encode(struct.pack("<d", time.time())).decode()[:12])
    await page.fill("#password-confirm", await page.input_value("#password"))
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


async def office(page, typ, title, name, steps):
    fr = await new_pad(page, typ, title)
    await wait_rev(fr, 1)
    await wait_app(fr)
    for cmd, params in steps:
        try:
            res = await craft(fr, typ, cmd, params)
            log(typ, cmd, json.dumps(res, ensure_ascii=False)[:300])
        except Exception as exc:  # noqa: BLE001
            log(typ, cmd, "ERREUR", repr(exc)[:200])
        await asyncio.sleep(2)
    await asyncio.sleep(4)
    await shot(page, name)
    return fr


async def run(browser, ctx, page):
    images, pdf = await make_assets(browser)
    await register(page)

    if "document" in ONLY:
        # Document : document d'exemple de WordCraft, enregistré sous son nom
        await office(page, "doc", "Open Studio handbook", "document",
                     [("file.new", {"template": "sample"}), ("file.saveAs", {"path": "Open Studio handbook.docx"}),
                      ("font.missing", {}), ("view.zoom", {"value": 100})])

    if "spreadsheet" in ONLY:
        # Tableur : exemple « budget » de GridCraft, avec son graphique
        await office(page, "sheet", "Household budget", "spreadsheet", [("file.new", {"sample": "budget"})])

    if "presentation" in ONLY:
        await presentation(page)
    if "pdf" in ONLY:
        await pdf_doc(page, pdf)
    if "video" in ONLY:
        await video(page, images)
    if "design" in ONLY:
        await design(page)
    if "cad" in ONLY:
        await cad(page)
    if "drive" in ONLY:
        await drive(page)


async def presentation(page):
    # Présentation : le modèle « Quarterly » de DeckCraft
    fr = await new_pad(page, "presentation", "Spring report")
    await wait_rev(fr, 1)
    await wait_app(fr)
    log("deckcraft file.new", await craft(fr, "presentation", "file.new", {"template": "Quarterly"}))
    await asyncio.sleep(6)
    await rename(fr, "presentation", "Spring report")
    await shot(page, "presentation")


async def pdf_doc(page, pdf):
    # PDF : la lettre d'information, aussi déposée dans le Drive (pour « Ouvrir dans … »)
    fr = await new_pad(page, "pdfcraft", "Spring newsletter")
    await wait_app(fr)
    await fr.evaluate(UPLOAD_JS, [to_js_bytes(pdf), "Spring newsletter.pdf", "application/pdf"])
    await fr.evaluate(ADOPT_JS, [to_js_bytes(pdf), "Spring newsletter.pdf"])
    await wait_rev(fr, 1)
    await asyncio.sleep(8)
    await shot(page, "pdf")


async def video(page, images):
    # Montage : trois images et un son du Drive, une séquence
    fr = await new_pad(page, "filmcraft", "Mountain trip")
    await wait_rev(fr, 1)
    media = [(n, b, "image/png") for n, b in images.items()] + [("Theme.wav", chord_wav(), "audio/wav")]
    for name, data, mime in media:
        href = await fr.evaluate(UPLOAD_JS, [to_js_bytes(data), name, mime])
        await fr.evaluate("(r) => APP.addMedia(r)", {"href": href, "name": name, "fileType": mime})
        await asyncio.sleep(2)
    await fr.wait_for_function("() => !APP.mediaSyncing", timeout=60000)
    proj = await craft(fr, "filmcraft", "project.inspect")
    items = [c.get("item") for c in (proj.get("root", {}).get("children", []) if isinstance(proj, dict) else [])]
    log("montage éléments", items)
    try:
        log("séquence", await craft(fr, "filmcraft", "file.newSequenceFromClip", {"items": items}))
    except Exception as exc:  # noqa: BLE001
        log("séquence (tous)", repr(exc)[:200])
        log("séquence", await craft(fr, "filmcraft", "file.newSequenceFromClip", {"items": items[:1]}))
    await asyncio.sleep(3)
    try:
        await craft(fr, "filmcraft", "file.save")
    except Exception as exc:  # noqa: BLE001
        log("montage file.save", repr(exc)[:200])
    await asyncio.sleep(6)
    await shot(page, "video")


async def design(page):
    # Design d'interface : la maquette d'exemple de FigCraft
    fr = await new_pad(page, "figcraft", "Weather app")
    await wait_app(fr)
    await fr.evaluate(ADOPT_JS, [to_js_bytes(open("/fixtures/glass-and-vectors.figcraft", "rb").read()), "Weather app.figcraft"])
    await wait_rev(fr, 1)
    await asyncio.sleep(8)
    await shot(page, "design")


async def cad(page):
    # DAO : le plan d'exemple de CADCraft
    fr = await new_pad(page, "cadcraft", "Apartment plan")
    await wait_rev(fr, 1)
    await asyncio.sleep(4)
    await fr.evaluate(ADOPT_JS, [to_js_bytes(open("/fixtures/apartment.dxf", "rb").read()), "Apartment plan.dxf"])
    await wait_rev(fr, 2)
    await asyncio.sleep(10)
    await shot(page, "cad")


async def drive(page):
    # Drive : les documents, le menu « Nouveau », puis « Ouvrir dans … »
    await page.goto(f"{BASE}/drive/")
    drv = await frame_of(page, "/drive/inner.html")
    await drv.locator(".cp-app-drive-element-row, .cp-app-drive-element").filter(has_text="Spring newsletter.pdf").first.wait_for(
        state="visible", timeout=60000)
    # Bandeaux d'aide (documentation, dossiers) : masqués, ils prennent la moitié de l'écran
    for fr in (page.main_frame, drv):
        hidden = await fr.evaluate("""() => ['Learn more about how CryptPad', 'Create as many nested folders'].map((txt) => {
            const els = [...document.querySelectorAll('body *')].filter((e) => e.textContent.includes(txt));
            let b = els[els.length - 1];
            while (b && b.parentElement && b.offsetWidth < 900) { b = b.parentElement; }
            if (!b || b === document.body || b.offsetHeight > 120) { return null; }
            b.style.display = 'none';
            return b.className || b.tagName;
        })""")
        log("bandeaux masqués", hidden)
    await asyncio.sleep(3)
    await shot(page, "drive")
    try:
        await drv.locator(".cp-app-drive-toolbar-new").first.click(timeout=10000)
        await asyncio.sleep(1.5)
        await page.screenshot(path=f"{OUT}/drive-new.png")
        log("capture drive-new")
        await page.keyboard.press("Escape")
        await drv.locator("body").click(position={"x": 5, "y": 5})
    except Exception as exc:  # noqa: BLE001
        log("menu Nouveau", repr(exc)[:200])
    item = drv.locator(".cp-app-drive-element-row, .cp-app-drive-element").filter(has_text="Spring newsletter.pdf").first
    await item.click(button="right")
    await asyncio.sleep(1.5)
    await page.screenshot(path=f"{OUT}/open-in.png")
    log("capture open-in")


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
        ctx = await browser.new_context(viewport=VIEWPORT, locale="en-US", timezone_id="Europe/Paris")
        ctx.on("page", lambda p: p.on("pageerror", lambda e: journal.append(f"[pageerror] {str(e)[:300]}")))
        page = await ctx.new_page()
        try:
            await run(browser, ctx, page)
        except Exception as exc:  # noqa: BLE001
            log("ÉCHEC", repr(exc)[:500])
            await page.screenshot(path=f"{OUT}/echec.png")
        finally:
            with open(f"{OUT}/journal-captures.txt", "w") as fh:
                fh.write("\n".join(journal))
            await browser.close()


asyncio.run(main())
