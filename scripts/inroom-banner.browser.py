"""Run the mini-player hit-target fixture with Python Playwright and Chromium."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    css = subprocess.check_output(
        [
            ROOT / "node_modules/.bin/sass", "--no-source-map", "--load-path=node_modules",
            "src/app/layout/ui/inroom-banner/inroom-banner.scss",
        ],
        cwd=ROOT,
        text=True,
    )
    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        file = Path(directory) / "index.html"
        file.write_text(f"""<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>{css}
:root {{
  color-scheme: light dark; --inroom-player-position: static;
  --touch-min: 48px; --sp-xs: 4px; --sp-s: 8px; --sp-m: 12px;
  --r-m: 12px; --r-l: 16px; --r-full: 999px; --inroom-banner-height: 60px;
  --mat-sys-title-small-size: .875rem; --mat-sys-title-small-line-height: 1.25rem;
  --focus-ring: currentColor; --motion-effects: 120ms; --motion-standard-easing: ease;
}}
* {{ box-sizing: border-box }}
body {{ margin: 8px; font: 1rem system-ui; }}
.banner-actions button {{ inline-size: 48px; block-size: 48px; }}
</style>
<div class="inroom-banner"><div class="inroom-banner-inner">
  <span class="banner-audio-icon" aria-hidden="true">◈</span>
  <button class="banner-host-btn" type="button" aria-label="View host">J</button>
  <div class="banner-room-copy">
    <button class="banner-room-name" type="button" onclick="this.dataset.clicked = 'yes'"
      aria-label="Back to room: French Bistro"><span>French Bistro</span></button>
    <span class="banner-room-status" role="status">Connected · Mic off</span>
  </div>
  <div class="banner-actions">
    <button type="button" aria-label="Unmute mic">M</button>
    <button type="button" aria-label="Leave room">L</button>
  </div>
</div></div>""", encoding="utf-8")
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 320, "height": 680}, has_touch=True)
        for width, compact in ((320, False), (320, True), (1024, False)):
            page.set_viewport_size({"width": width, "height": 680})
            page.goto(file.as_uri())
            dark_rtl = compact
            page.emulate_media(
                color_scheme="dark" if dark_rtl else "light",
                reduced_motion="reduce" if dark_rtl else "no-preference",
                forced_colors="active" if dark_rtl else "none",
            )
            if compact:
                page.evaluate("""() => {
                  document.documentElement.dir = 'rtl';
                  document.documentElement.style.fontSize = '150%';
                  document.querySelector('.inroom-banner').classList.add('inroom-banner-compact');
                  document.querySelector('.banner-host-btn').remove();
                }""")
            copy = page.locator(".banner-room-copy").bounding_box()
            back = page.get_by_role("button", name="Back to room: French Bistro")
            status = page.get_by_role("status").bounding_box()
            assert copy["height"] >= 48
            page.touchscreen.tap(status["x"] + status["width"] / 2, status["y"] + status["height"] / 2)
            assert back.get_attribute("data-clicked") == "yes", "Tapping the status must return to the room"
            back.evaluate("(element) => element.removeAttribute('data-clicked')")
            back.focus()
            page.keyboard.press("Enter")
            assert back.get_attribute("data-clicked") == "yes"
            mic = page.get_by_role("button", name="Unmute mic")
            assert mic.evaluate("(button) => { const b = button.getBoundingClientRect(); return button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); }")
            assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        browser.close()
        print("Mini-player: mobile, compact RTL, and desktop tap and keyboard checks passed.")


if __name__ == "__main__":
    main()
