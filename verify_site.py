"""Check the built page in one muted headless Chrome at phone and desktop sizes.

    python C:\\Users\\nflat\\.kelvarion\\with_heavy_lock.py -- .venv\\Scripts\\python web\\verify_site.py <site.css> <out-dir>

<site.css> is a copy of the live /assets/site.css.
"""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parent


def main(css: str, out: str) -> int:
    out_dir = Path(out)
    staging = out_dir / "site" / "assets"
    if staging.exists():
        shutil.rmtree(staging)
    shutil.copytree(WEB / "assets", staging)
    shutil.copyfile(css, staging / "site.css")

    problems: list[str] = []
    with sync_playwright() as play:
        browser = play.chromium.launch(channel="chrome", headless=True, args=["--mute-audio", "--allow-file-access-from-files"])
        try:
            for label, width, height, mobile in (("phone", 390, 844, True), ("desktop", 1280, 800, False)):
                context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
                page = context.new_page()
                page.on("pageerror", lambda e, label=label: problems.append(f"{label}: script error {e}"))
                page.goto((staging / "index.html").as_uri(), wait_until="load")
                page.evaluate("document.querySelectorAll('img').forEach(i => i.loading = 'eager')")
                page.wait_for_function("[...document.images].every(i => i.complete)", timeout=15000)
                report = page.evaluate(
                    """() => ({
                        scroll: document.documentElement.scrollWidth,
                        client: document.documentElement.clientWidth,
                        broken: [...document.images].filter(i => !i.naturalWidth).map(i => i.src),
                        images: document.images.length,
                        wide: [...document.querySelectorAll('body *')]
                            .filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
                            .map(e => e.tagName + '.' + e.className),
                    })"""
                )
                # Playback is muted by the browser flag; this checks the file decodes and plays.
                audio = page.evaluate(
                    """async () => {
                        const a = document.querySelector('audio');
                        await a.play();
                        await new Promise(r => setTimeout(r, 700));
                        const out = {source: a.currentSrc.split('/').pop(), duration: a.duration, time: a.currentTime};
                        a.pause(); a.currentTime = 0;
                        return out;
                    }"""
                )
                print(label, report, audio)
                if report["scroll"] > report["client"] or report["wide"]:
                    problems.append(f"{label}: horizontal overflow {report}")
                if report["broken"]:
                    problems.append(f"{label}: broken images {report['broken']}")
                if not audio["time"] > 0:
                    problems.append(f"{label}: audio did not play {audio}")
                page.screenshot(path=str(out_dir / f"{label}_top.png"))
                page.screenshot(path=str(out_dir / f"{label}_full.png"), full_page=True)
                page.locator("#godot-dialogue-quest").screenshot(path=str(out_dir / f"{label}_quest.png"))
                page.locator("#ui-sfx").screenshot(path=str(out_dir / f"{label}_sfx.png"))
                context.close()
        finally:
            browser.close()

    for problem in problems:
        print("PROBLEM", problem)
    print("OK" if not problems else "FAILED")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:3]))
