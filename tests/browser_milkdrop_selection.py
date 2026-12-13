"""Verify the frozen courtyard and personal MilkDrop playlist with real WebGL."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_milkdrop import advance, close_panel, current_preset, expect_render, isolate_schedule, panel, transport


def exercise(browser, url, mobile, shots):
    page = browser.new_page(viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 720},
                            is_mobile=mobile, has_touch=mobile)
    isolate_schedule(page.context)
    page.clock.install()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:300]) if "Shader Error" in m.text else None)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("document.body.dataset.yardBackdrop==='live'", timeout=60000)
    page.evaluate("""async () => {
      const {Scene} = await import('./yard/vendor/three.module.js');
      const prev = Scene.prototype.onAfterRender;
      const q = window.qaSwitch = {frames:0};
      Scene.prototype.onAfterRender = function(r,s,c,...args) {
        if (this.userData.solarLighting) {
          q.frames++;
          q.pose = [...c.position.toArray(),...c.quaternion.toArray(),c.fov,this.userData.animationTimeMs];
          if (q.returning) { q.first = q.pose; q.returning = false; }
        }
        return prev.call(this,r,s,c,...args);
      };
      window.addEventListener('inteon-milkdrop-activity', () => {
        if (document.documentElement.dataset.milkdropRendering === 'true') {
          q.before = q.pose; q.stopped = q.frames;
        } else q.returning = true;
      });
    }""")
    page.wait_for_function("qaSwitch.frames > 5")
    transport(page, False)
    page.wait_for_function("inteonAudioBands.read().playing")
    expect_render(page, False)
    advance(page, 62)
    expect_render(page, True)
    advance(page, 35)
    assert page.evaluate("qaSwitch.frames === qaSwitch.stopped")
    advance(page, 26)
    expect_render(page, False)
    page.wait_for_function("qaSwitch.first")
    before, after = page.evaluate("[qaSwitch.before,qaSwitch.first]")
    assert max(abs(a-b) for a,b in zip(before, after)) < 1e-6, (before, after)
    assert page.evaluate("inteonAudioBands.read().playing")
    original = panel(page, False).locator("option").count()
    page.locator("#milkdrop-pick").click()
    expect_render(page, True)
    keep = []
    for i in range(2):
        chosen = page.locator("#milkdrop-browse").input_value()
        current_preset(page, expected=chosen)
        keep.append(chosen)
        page.locator("#milkdrop-star").click()
        assert page.locator("#milkdrop-star").get_attribute("aria-pressed") == "true"
        if not i:
            if shots:
                page.wait_for_timeout(650)
                page.screenshot(path=shots / ("picker-mobile.jpg" if mobile else "picker-desktop.jpg"))
            page.locator("#milkdrop-forward").click()
    assert len(set(keep)) == 2
    page.locator("#milkdrop-save").click()
    expect_render(page, False)
    choice = page.locator("#milkdrop-preset")
    assert sorted(choice.locator("option").evaluate_all("o=>o.map(x=>x.value)")) == sorted(["auto","off",*keep])
    close_panel(page, False)
    advance(page, 61)
    expect_render(page, True)
    first = current_preset(page)
    assert first in keep
    advance(page, 25)
    assert current_preset(page, previous=first) in keep
    page.reload(wait_until="domcontentloaded")
    panel(page, False)
    page.wait_for_function("document.querySelector('#milkdrop-preset').options.length===4")
    page.locator("#milkdrop-reset").click()
    assert choice.locator("option").count() == original
    assert not errors, errors
    print("mobile" if mobile else "desktop", "same pose and animation clock, favorites and reset", keep, flush=True)
    page.close()


if __name__ == "__main__":
    address = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"
    directory = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    if directory:
        directory.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge", args=["--mute-audio", "--enable-unsafe-swiftshader"])
        for touch in (False, True):
            exercise(browser, address, touch, directory)
        browser.close()
