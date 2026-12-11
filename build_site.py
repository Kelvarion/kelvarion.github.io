"""Build the kelvarionworks.com/assets/ showcase page from the packs' real previews.

    .venv\\Scripts\\python web\\build_site.py

web/assets/ mirrors the live /assets/ folder:
    index.html              -> /assets/index.html
    store/*                 -> /assets/store/*
    og/game-dev-assets.png  -> /assets/og/game-dev-assets.png
/assets/site.css and /kw.js are the live site's own files and are not built here.
"""

from __future__ import annotations

import html
import json
import re
import shutil
import subprocess
from pathlib import Path

import soundfile
from PIL import Image, ImageDraw, ImageFont

WEB = Path(__file__).resolve().parent
PACKS = WEB.parent / "packs"
OUT = WEB / "assets"
URL = "https://kelvarionworks.com/assets/"
TITLE = "Game dev asset packs: UI kit, Godot 4 code kits and UI sounds"
DESCRIPTION = (
    "Four Kelvarion packs for indie games: a UI and HUD kit, two Godot 4 code kits (saves and "
    "inventory; dialogue and quests) and 216 menu sounds. Launching soon."
)
ICON = (
    "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E"
    "%3Crect%20width%3D%2232%22%20height%3D%2232%22%20rx%3D%228%22%20fill%3D%22%234fd2f5%22%2F%3E%3Cpath%20d%3D%22"
    "M9%207h4.4v7.6L19.8%207H25l-7.2%208.4L25.4%2025h-5.3l-5.3-6.8-1.4%201.6V25H9z%22%20fill%3D%22%2304131b%22%2F%3E%3C%2Fsvg%3E"
)

UI = "kelvarion-ui-hud-essentials-v1"
GODOT = "kelvarion-godot4-core-systems-v1"
SFX = "kelvarion-ui-menu-sfx-v1"
QUEST = "kelvarion-godot4-dialogue-quest-v1"

# (output name, source preview, alt text)
IMAGES = {
    "ui-banner": (UI, "banner_1280x720.png", "UI and HUD kit banner with widgets in the three themes"),
    "ui-widgets": (UI, "showcase_01_themes_and_widgets.png", "Buttons, panels, bars and slots in the dark, parchment and minimalist themes"),
    "ui-icons": (UI, "showcase_02_icons_and_hud_mockup.png", "The HUD icon set and a mock game HUD built from the kit"),
    "godot-banner": (GODOT, "banner_1280x720.png", "Godot 4 Core Systems banner"),
    "godot-architecture": (GODOT, "showcase_01_architecture.png", "Diagram of the save, inventory, juice and audio systems"),
    "godot-api": (GODOT, "showcase_02_api_reference.png", "API reference sheet for the four Godot systems"),
    "quest-banner": (QUEST, "banner_1280x720.png", "Godot 4 Dialogue, Quest and State Machine Kit banner"),
    "quest-dialogue": (QUEST, "screens/dialogue_choices.png", "The demo running in Godot: a character offers four dialogue choices"),
    "quest-systems": (QUEST, "showcase_01_systems.png", "The dialogue, quest and state machine systems with demo screenshots"),
    "quest-code": (QUEST, "showcase_02_data_and_code.png", "Dialogue and quest JSON beside the GDScript that runs them"),
    "sfx-banner": (SFX, "banner_1280x720.png", "UI and menu sound library with waveforms in three styles"),
    "sfx-catalog": (SFX, "showcase_01_catalog.png", "All sixteen sound categories with a waveform for each style"),
    "sfx-spectrograms": (SFX, "showcase_02_waveforms.png", "Waveforms and spectrograms comparing the three sound styles"),
}


def build_images() -> dict[str, tuple[int, int]]:
    sizes = {}
    for name, (pack, source, _alt) in IMAGES.items():
        with Image.open(PACKS / pack / "previews" / source) as image:
            image = image.convert("RGB")
            if image.width > 1280:
                image = image.resize((1280, round(image.height * 1280 / image.width)), Image.LANCZOS)
            image.save(OUT / "store" / f"{name}.webp", "WEBP", quality=86, method=6)
            sizes[name] = image.size
    return sizes


def build_audio() -> float:
    reel = PACKS / SFX / "previews" / "audition_reel.ogg"
    shutil.copyfile(reel, OUT / "store" / "ui-sfx-audition-reel.ogg")
    # MP3 fallback for browsers without Ogg Vorbis support.
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(reel), "-map_metadata", "-1", "-fflags", "+bitexact",
         "-c:a", "libmp3lame", "-q:a", "4", str(OUT / "store" / "ui-sfx-audition-reel.mp3")],
        check=True,
    )
    return soundfile.info(str(reel)).duration


def og_card() -> None:
    fonts = Path(r"C:\Windows\Fonts")
    card = Image.new("RGB", (1200, 630), "#07090c")
    draw = ImageDraw.Draw(card)

    def text(x, y, value, size, color, bold=False):
        face = ImageFont.truetype(str(fonts / ("segoeuib.ttf" if bold else "segoeui.ttf")), size)
        box = draw.textbbox((x, y), value, font=face)
        if box[2] > 1144:
            raise ValueError(f"OG text too wide: {value!r}")
        draw.text((x, y), value, font=face, fill=color)

    text(60, 52, "KELVARION", 28, "#4fd2f5", True)
    text(60, 96, "Game dev asset packs", 76, "#ffffff", True)
    text(60, 202, "UI kit  \u2022  Godot 4 code kits  \u2022  UI sound effects", 34, "#dde4ea")
    for column, name in enumerate((UI, GODOT, QUEST, SFX)):
        with Image.open(PACKS / name / "previews" / "cover_630x500.png") as cover:
            thumb = cover.convert("RGB").resize((259, 206), Image.LANCZOS)
        x = 60 + column * 275
        card.paste(thumb, (x, 316))
        draw.rectangle((x - 1, 315, x + 259, 522), outline="#1f2933", width=2)
    text(60, 576, "Launching soon  \u2022  kelvarionworks.com/assets/", 26, "#8a97a8")
    card.save(OUT / "og" / "game-dev-assets.png", optimize=True)


def figure(name: str, sizes, lazy: bool = True) -> str:
    width, height = sizes[name]
    alt = html.escape(IMAGES[name][2], quote=True)
    loading = ' loading="lazy"' if lazy else ' fetchpriority="high"'
    return f'<img src="store/{name}.webp" alt="{alt}" width="{width}" height="{height}"{loading}>'


def pack_section(anchor, title, price, summary, bullets, images, sizes, limits, extra="", first=False) -> str:
    items = "".join(f"<li>{b}</li>" for b in bullets)
    thumbs = "".join(f'<a href="store/{n}.webp">{figure(n, sizes)}</a>' for n in images[1:])
    return f"""<section class="pack" id="{anchor}">
<h2>{title}</h2>
<p class="status"><span class="price">{price}</span> <span class="soon">Launching soon on Gumroad and itch.io</span></p>
<p>{summary}</p>
<figure>{figure(images[0], sizes, lazy=not first)}</figure>
{extra}<ul>{items}</ul>
<div class="shots">{thumbs}</div>
<p class="note">{limits}</p>
</section>
"""


def page(sizes, reel_seconds: float) -> str:
    breadcrumbs = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Kelvarion", "item": "https://kelvarionworks.com/"},
            {"@type": "ListItem", "position": 2, "name": "Game dev assets", "item": URL},
        ],
    }
    player = f"""<div class="player">
<p><strong>Listen:</strong> one sound from each category, Clean Minimal first, then Sci-Fi Glass, then Warm Wood ({round(reel_seconds)} seconds).</p>
<audio controls preload="none" data-reel>
<source src="store/ui-sfx-audition-reel.ogg" type="audio/ogg">
<source src="store/ui-sfx-audition-reel.mp3" type="audio/mpeg">
<a href="store/ui-sfx-audition-reel.mp3">Download the audio sample (MP3)</a>
</audio>
</div>
"""
    sections = "".join([
        pack_section(
            "ui-hud-kit", "Clean UI &amp; HUD Kit", "$12",
            "Pixel-aligned 9-slice widgets and tintable HUD icons in three themes: Dark Slate Sci-Fi, Warm Cozy Parchment and Clean Minimalist.",
            [
                "186 assets: 138 themed widgets and 48 HUD icons",
                "Each asset as SVG source, 1x PNG and 2x PNG (558 files)",
                "Normal, hover, pressed and disabled states for every button",
                "9-slice margins listed in the README and a manifest file",
                "Free 20-asset Lite sample at launch",
            ],
            ["ui-banner", "ui-widgets", "ui-icons"], sizes,
            "It is a 2D art kit: no engine scenes, scripts or fonts are included.", first=True,
        ),
        pack_section(
            "godot-core-systems", "Godot 4 Core Systems", "$19",
            "Drop-in GDScript for the parts every game needs: saving, inventory, game feel and sound effect playback. Use one system or all four.",
            [
                "SaveManager: backup-before-replace writes, recovery from damaged files, schema migrations",
                "GridInventory: stacks, weight limits and a drag-and-drop grid with keyboard and gamepad support",
                "JuiceManager: camera shake, hitstop, squash and stretch, reduced-motion switch",
                "AudioPool: pooled voices with priorities, per-sound caps and pitch variance",
                "25 headless tests you can run yourself; tested on Godot 4.3, 4.7.2 and 4.8 (Windows)",
                "Free Lite sample at launch: the complete AudioPool system",
            ],
            ["godot-banner", "godot-architecture", "godot-api"], sizes,
            "Web, mobile and C# projects have not been tested. The save checksum detects damage; it is not encryption or anti-cheat.",
            extra='<p>Writing a story game? SaveManager can store the dialogue flags and quest progress from the <a href="#godot-dialogue-quest">Dialogue, Quest &amp; State Machine Kit</a>.</p>\n',
        ),
        pack_section(
            "godot-dialogue-quest", "Godot 4 Dialogue, Quest &amp; State Machine Kit", "$19",
            'Branching conversations, quest chains and node-based states in GDScript. Its save data goes straight into the SaveManager from <a href="#godot-core-systems">Godot 4 Core Systems</a> (sold separately; not required).',
            [
                "Dialogue: JSON branching, conditions, variables, choices and a typewriter box with portraits and a reduced-motion switch",
                "Quests: multi-step objectives, prerequisite chains and rewards that pay once",
                "State machine: one node per state, with guards and history",
                "28 headless tests you can run yourself; tested on Godot 4.3, 4.7.2 and 4.8 (Windows)",
                "Free Lite sample at launch: the complete state machine",
            ],
            ["quest-banner", "quest-dialogue", "quest-systems", "quest-code"], sizes,
            "No visual graph editor or translation system. Web, mobile, console and C# projects have not been tested.",
        ),
        pack_section(
            "ui-sfx", "UI &amp; Menu SFX Library", "$9",
            "216 synthesized interface sounds in three styles: Clean Minimal, Sci-Fi Glass and Warm Wood.",
            [
                "16 categories, including click, hover, confirm, cancel, error, pickup, equip, level up and achievement",
                "WAV (44.1 kHz, 16-bit, mono) and OGG for every sound",
                "Peaks below -1 dBFS, trimmed, and level-matched within each category",
                "Royalty-free for commercial games",
                "Free 30-sound Lite sample at launch",
            ],
            ["sfx-banner", "sfx-catalog", "sfx-spectrograms"], sizes,
            "These are synthesized sounds: no recorded foley, voices, music or loops.", extra=player,
        ),
    ])
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLE}</title>
<meta name="description" content="{DESCRIPTION}">
<meta name="theme-color" content="#07090c">
<link rel="canonical" href="{URL}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kelvarion">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{DESCRIPTION}">
<meta property="og:url" content="{URL}">
<meta property="og:image" content="{URL}og/game-dev-assets.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Kelvarion game dev asset packs">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{ICON}">
<link rel="stylesheet" href="site.css">
<style>
.pack{{border-top:1px solid var(--line);margin-top:48px}}
.pack h2{{margin-top:32px}}
.status{{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:0}}
.soon{{border:1px solid var(--line);border-radius:999px;padding:3px 12px;font-size:14px;color:var(--muted)}}
.shots{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:16px 0}}
.shots img{{display:block;width:100%;height:auto;border-radius:10px;border:1px solid var(--line)}}
.player{{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:4px 18px 18px}}
audio{{width:100%}}
</style>
<script type="application/ld+json">{json.dumps(breadcrumbs, separators=(",", ":"))}</script>
<script defer src="/kw.js"></script>
</head>
<body>
<header class="top"><a class="home" href="../">Kelvarion</a><a href="../#extensions">Extensions</a><a href="../tools/">Tools</a><a href="../guides/">Guides</a></header>
<main>
<h1>Game dev asset packs</h1>
<p class="lede">Practical building blocks for indie games: interface art, core systems code and menu sounds. None of them is on sale yet.</p>
<div class="callout">How these are made: original code, written with AI assistance, generates the art and sounds. No third-party art, recordings or AI image or audio generators are used.</div>
<nav class="cta" aria-label="Packs"><a class="btn ghost" href="#ui-hud-kit">UI &amp; HUD kit</a><a class="btn ghost" href="#godot-core-systems">Core systems</a><a class="btn ghost" href="#godot-dialogue-quest">Dialogue &amp; quests</a><a class="btn ghost" href="#ui-sfx">UI sounds</a></nav>
{sections}</main>
<footer>Made by Kelvarion &middot; Support: <a href="mailto:kelvariondev@gmail.com">kelvariondev@gmail.com</a></footer>
<script>
document.querySelector('audio[data-reel]').addEventListener('play', function () {{
  if (window.kwTrack) window.kwTrack('audio_sample_play', 'ui-sfx');
}}, {{ once: true }});
</script>
</body>
</html>
"""


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "store").mkdir(parents=True)
    (OUT / "og").mkdir()
    sizes = build_images()
    seconds = build_audio()
    og_card()
    document = page(sizes, seconds)
    (OUT / "index.html").write_text(document, encoding="utf-8", newline="\n")

    for reference in re.findall(r'(?:src|href)="((?:store|og)/[^"]+)"', document):
        assert (OUT / reference).is_file(), reference
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', document):
        json.loads(block)
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"built {OUT} ({total / 1024:.0f} KB, reel {seconds:.1f} s)")


if __name__ == "__main__":
    main()
