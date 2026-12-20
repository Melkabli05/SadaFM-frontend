"""Run with Python Playwright and Chromium installed: python scripts/mobile-tabbar.browser.py.

A layout fixture uses the production Sass; Angular specs cover the real DOM,
routing, and badges separately. Set CHROMIUM_PATH to use an existing browser.
"""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def compile_style(path):
    return subprocess.check_output(
        [ROOT / "node_modules/.bin/sass", "--no-source-map", "--load-path=node_modules", path],
        cwd=ROOT,
        text=True,
    )


def fixture():
    # Replace Angular's host selector with the corresponding fixture element.
    nav = compile_style("src/app/layout/ui/mobile-tabbar/mobile-tabbar.scss")
    nav = nav.replace(":host(", "app-mobile-tabbar:is(").replace(":host", "app-mobile-tabbar")
    for side in ("left", "right"):
        nav = nav.replace(f"env(safe-area-inset-{side}, 0px)", "var(--simulated-inset)")
    shell = compile_style("src/app/layout/main-layout/main-layout.scss")
    tabs = "".join(
        f'<a class="mobile-tab{" active" if label == "Rooms" else ""}" href="#{label}">'
        f'<span class="mobile-tab-icon" aria-hidden="true">'
        + ('<app-user-avatar class="mobile-tab-avatar">●</app-user-avatar>' if label == "Profile" else '<mat-icon>◯</mat-icon>')
        + "</span>"
        + f'<span class="mobile-tab-label">{label}</span></a>'
        for label in ("Rooms", "People", "Chats", "Alerts", "Profile")
    )
    return f"""<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>{nav}{shell}
:root {{
  --sp-xs: 4px; --sp-s: 8px; --sp-m: 12px; --touch-min: 48px;
  --mobile-tabbar-height: max(56px, 3.5rem); --mobile-tabbar-offset: 12px;
  --mobile-tabbar-clearance: calc(var(--mobile-tabbar-height) + var(--mobile-tabbar-offset) + 28px);
  --simulated-inset: 0px; --page-pad-y: 16px; --icon-l: 24px;
  color-scheme: light dark;
  --mat-sys-primary: light-dark(#005e79, #7ad9f1);
  --mat-sys-inverse-primary: light-dark(#7ad9f1, #005e79);
  --mat-sys-on-primary: light-dark(white, #003547);
  --rooms-daily-blue: light-dark(#2568a1, #92ccf8);
  --rooms-daily-blue-shift: #90d8ff;
  --r-l-inc: 18px; --r-l-max: 20px; --r-full: 999px; --r-s: 8px;
  --motion-fast-spatial: 300ms cubic-bezier(.25, .75, .25, 1);
  --motion-fast-effects: 140ms ease-out; --motion-effects: 120ms; --motion-spring-easing: ease-out; --motion-standard-easing: ease;
}}
* {{ box-sizing: border-box }}
body {{ margin: 0; font-family: system-ui }}
.main {{ justify-content: end }}
.mobile-golive-fab {{ background: transparent; color: var(--mat-sys-on-primary); border: 0; align-items: center; justify-content: center }}
</style>
<div class="app"><main class="main"><button id="last">Last page control</button></main></div>
<app-mobile-tabbar class="with-chats">
  <nav class="mobile-tab-nav" aria-label="Primary">{tabs}</nav>
  <div class="mobile-golive">
    <span class="mobile-golive-ink" aria-hidden="true"></span>
    <button class="mobile-golive-fab" aria-label="Start a room"><mat-icon aria-hidden="true">+</mat-icon></button>
  </div>
</app-mobile-tabbar>
<script>
const dock = document.querySelector('app-mobile-tabbar');
const app = document.querySelector('.app');
const measure = () => app.style.setProperty('--mobile-nav-height', Math.ceil(dock.getBoundingClientRect().height) + 'px');
new ResizeObserver(measure).observe(dock);
measure();
</script>"""


def main():
    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        page_file = Path(directory) / "index.html"
        page_file.write_text(fixture(), encoding="utf-8")
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 344, "height": 680}, has_touch=True)
        page.goto(page_file.as_uri())
        nav = page.get_by_role("navigation", name="Primary")
        assert nav.get_by_role("link").all_text_contents() == [
            "◯Rooms", "◯People", "◯Chats", "◯Alerts", "●Profile"
        ]
        # Simulated safe-area gutters reduce the dock to 300px on a 344px screen.
        page.evaluate("document.documentElement.style.setProperty('--simulated-inset', '22px')")
        dock = page.locator("app-mobile-tabbar")
        button = page.get_by_role("button", name="Start a room")
        ink = page.locator(".mobile-golive-ink")
        page.wait_for_function("""() => document.querySelector('.app').style.getPropertyValue('--mobile-nav-height')
          === Math.ceil(document.querySelector('app-mobile-tabbar').getBoundingClientRect().height) + 'px'""")
        btn = button.bounding_box()
        assert btn["y"] + btn["height"] <= nav.bounding_box()["y"]
        assert all(link.bounding_box()["width"] >= 48 for link in nav.get_by_role("link").all())
        last = page.locator("#last").bounding_box()
        assert last["y"] + last["height"] <= dock.bounding_box()["y"]
        assert ink.bounding_box() == btn
        for width in (344, 430):
            page.set_viewport_size({"width": width, "height": 680})
            icons = dock.locator("mat-icon, app-user-avatar").all()
            assert len(icons) == 6
            assert all((icon.bounding_box()["width"], icon.bounding_box()["height"]) == (24, 24)
                       for icon in icons)
            assert button.bounding_box()["width"] >= 48
        page.set_viewport_size({"width": 344, "height": 680})
        first = button.screenshot(animations="allow")
        page.wait_for_function("""() => document.querySelector('.mobile-golive-ink').getAnimations({subtree:true})
          .some(animation => animation.currentTime > 2400)""")
        assert button.screenshot(animations="allow") != first, "The color layer must visibly move"
        # A decorative introduction must not keep replaying.
        assert ink.evaluate("""(element) => element.getAnimations({subtree:true})
          .every(animation => animation.effect.getTiming().iterations === 1)""")
        # Media preference does not change the native hit target.
        original_bounds = button.bounding_box()
        button.hover()
        page.mouse.down()
        page.wait_for_function("""() => getComputedStyle(document.querySelector('.mobile-golive-ink')).borderRadius === '8px'""")
        assert button.bounding_box() == original_bounds
        page.mouse.up()
        button.evaluate("(element) => element.setAttribute('aria-busy', 'true')")
        page.wait_for_function("""() => getComputedStyle(document.querySelector('.mobile-golive-ink')).borderRadius === '8px'""")
        assert button.bounding_box() == original_bounds
        button.evaluate("(element) => element.removeAttribute('aria-busy')")
        page.emulate_media(color_scheme="dark", reduced_motion="reduce")
        button.evaluate("(element) => element.setAttribute('aria-busy', 'true')")
        page.wait_for_function("""() => getComputedStyle(document.querySelector('.mobile-golive-ink')).borderRadius === '18px'""")
        assert ink.evaluate("(element) => getComputedStyle(element).transitionDuration") == "0s"
        assert ink.evaluate("(element) => getComputedStyle(element, '::after').backgroundImage") != "none"
        still = button.screenshot(animations="allow")
        assert button.screenshot(animations="allow") == still
        assert ink.evaluate("(element) => element.getAnimations({subtree:true}).length") == 0
        page.emulate_media(forced_colors="active")
        assert not ink.is_visible()
        browser.close()
        print("Five tabs, stacked create action, page clearance, and motion preferences passed.")


if __name__ == "__main__":
    main()
