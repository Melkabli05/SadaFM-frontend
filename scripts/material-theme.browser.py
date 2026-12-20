"""Check production theme tokens in Chromium with Python Playwright and Dart Sass."""
import os
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    css = subprocess.check_output(
        [ROOT / "node_modules/.bin/sass", "--no-source-map", "--load-path=node_modules",
         "src/styles/main.scss"],
        cwd=ROOT,
        text=True,
    )
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 320, "height": 660}, reduced_motion="reduce")
        # Apply the public Material variables as their actual CSS properties.
        page.set_content("""
          <div id="solid" style="background:var(--mat-sys-primary);color:var(--mat-sys-on-primary)">Ocean</div>
          <button id="outline" style="border:var(--mat-button-outlined-outline-width) solid
            var(--mat-button-outlined-outline-color)">Try again</button>
          <div id="sheet" class="sada-searchable-picker-sheet"
            style="border-radius:var(--mat-bottom-sheet-container-shape)">Countries</div>
          <div id="weight" class="sada-type-title-medium-emphasized">Example</div>
          <div id="motion" style="transition:transform var(--motion-fast-spatial),
            opacity var(--motion-fast-effects)"></div>
        """)
        page.add_style_tag(content=css)
        solid = page.locator("#solid")
        # Query actual colors because light-dark() may survive in a custom property's CSS value.
        for scheme, ocean, ink, stroke in (
            ("light", "rgb(0, 94, 121)", "rgb(255, 255, 255)", "rgb(112, 129, 142)"),
            ("dark", "rgb(122, 217, 241)", "rgb(0, 53, 71)", "rgb(141, 158, 172)"),
        ):
            page.emulate_media(color_scheme=scheme, reduced_motion="reduce")
            # Match the explicit preference applied by ThemeService; avoid an
            # asynchronous OS color-scheme transition in the browser fixture.
            page.evaluate("(scheme) => document.documentElement.style.colorScheme = scheme", scheme)
            page.wait_for_function(
                "(expected) => getComputedStyle(document.querySelector('#solid')).backgroundColor === expected",
                arg=ocean,
                timeout=2000,
            )
            assert solid.evaluate("(e) => getComputedStyle(e).color") == ink
            assert page.locator("#outline").evaluate("""(e) => {
                const s = getComputedStyle(e);
                return [s.borderTopWidth, s.borderTopColor];
            }""") == ["1px", stroke]
            assert page.locator("#sheet").evaluate("(e) => getComputedStyle(e).borderRadius") == "28px 28px 0px 0px"
            assert page.locator("#weight").evaluate("(e) => getComputedStyle(e).fontWeight") == "700"
            motion = page.locator("#motion").evaluate("""(e) => {
                const s = getComputedStyle(e);
                return [s.transitionDuration, s.getPropertyValue('--motion-fast-spatial').trim(),
                        s.getPropertyValue('--motion-fast-effects').trim()];
            }""")
            assert all(float(duration.strip().removesuffix("s")) <= 0.00001
                       for duration in motion[0].split(",")), motion
            assert motion[1:] == ["0ms linear", "0ms linear"], motion
        browser.close()
        print("Theme colors, outlined stroke, sheet corners, emphasis and reduced motion passed.")


if __name__ == "__main__":
    main()
