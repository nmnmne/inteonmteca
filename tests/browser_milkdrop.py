"""Verify the MilkDrop overlay on the DJ console and listening room. Pass the site's base URL."""
import sys
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright


# Sample the final draw before WebGL discards its backbuffer.
PROBE = """(() => {
  const sample = window.milkdropTestSample = {armed: false, value: null};
  for (const context of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!context) continue;
    for (const name of ['drawArrays', 'drawElements']) {
      const draw = context.prototype[name];
      context.prototype[name] = function(...args) {
        const result = draw.apply(this, args);
        if (sample.armed && this.canvas.id === 'milkdrop-overlay' && !this.getParameter(this.FRAMEBUFFER_BINDING)) {
          sample.armed = false;
          const thumbnail = document.createElement('canvas');
          thumbnail.width = 64; thumbnail.height = 32;
          const ctx = thumbnail.getContext('2d', {willReadFrequently:true});
          ctx.drawImage(this.canvas, 0, 0, 64, 32);
          const pixels = ctx.getImageData(0, 0, 64, 32).data;
          let lit = 0, hash = 2166136261;
          for (let i=0; i<pixels.length; i+=4) {
            if (pixels[i+3] && Math.max(pixels[i],pixels[i+1],pixels[i+2]) > 12) lit++;
            for (let c=0; c<4; c++) hash = Math.imul(hash ^ pixels[i+c],16777619);
          }
          sample.value = {hash:hash>>>0, lit};
        }
        return result;
      };
    }
  }
})();"""


def pixels(page):
    page.evaluate("milkdropTestSample.value=null; milkdropTestSample.armed=true")
    page.wait_for_function("milkdropTestSample.value !== null")
    frame = page.evaluate("milkdropTestSample.value")
    assert frame["lit"] >= 10, frame
    return frame["hash"]


def panel(page, room):
    if not room:
        wake_console(page)
    page.locator("[data-sound-open]" if room else ".compact-sound").click()
    select = page.locator("#milkdrop-preset")
    select.wait_for()
    return select


def close_panel(page, room):
    page.locator(".sound-close" if room else "#dialog-close").click()


def wake_console(page):
    if page.locator("#yard-dj-compact[data-ultra]").count():
        page.mouse.click(100, 100)


def transport(page, room):
    if not room:
        wake_console(page)
    page.locator("#immersive-play" if room else ".compact-play").click()


def expect_render(page, active):
    page.wait_for_function(
        "wanted => (document.documentElement.dataset.milkdropRendering === 'true') === wanted",
        arg=active,
    )


def exercise(browser, url, room):
    context = browser.new_context(viewport={"width": 390, "height": 844} if room else {"width": 1280, "height": 720},
                                  is_mobile=room, has_touch=room, reduced_motion="reduce" if room else "no-preference")
    context.add_init_script(PROBE)
    page = context.new_page()
    page.set_default_timeout(20_000)
    try:
        page.goto(urljoin(url, "listening-room.html") if room else url, wait_until="domcontentloaded")
        select = panel(page, room)
        assert select.input_value() == "off"
        assert set(select.locator("option").evaluate_all("options => options.map(o=>o.value)")) == {"off", "tunnel", "chrome"}

        page.evaluate("localStorage.setItem('inteon.milkdrop.preset', 'ribbons')")
        page.reload(wait_until="domcontentloaded")
        assert panel(page, room).input_value() == "off", "A retired preset should leave the overlay off"
        close_panel(page, room)
        expect_render(page, False)
        if room:
            track_list = page.locator("#track-list")
            track_list.click(position={"x": 40, "y": 42})
        else:
            transport(page, room)
        page.wait_for_function("""() => {
            const s = window.inteonAudioBands?.read();
            return s?.playing && s.bass + s.mid + s.high > 0;
        }""")
        canvas = page.locator("#milkdrop-overlay")
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        expect_render(page, False)
        assert canvas.is_hidden(), "The retired preset appeared during playback"
        select = panel(page, room)
        select.select_option("tunnel")
        close_panel(page, room)
        expect_render(page, True)
        css = canvas.evaluate("""c => {
            const b=c.getBoundingClientRect(), s=getComputedStyle(c);
            return [s.pointerEvents, s.mixBlendMode, s.zIndex, b.width, b.height, getComputedStyle(c).opacity];
        }""")
        assert css[0:2] == ["none", "screen"] and css[2] != "auto" and min(css[3:5]) > 100 and float(css[5]) > 0, css
        first = pixels(page)
        page.wait_for_timeout(160)
        assert pixels(page) != first, "Rendered tunnel pixels did not change during playback"
        dimensions = []
        for level in (1, 10):
            page.evaluate("level => inteonGraphicsQuality.setManualLevel(level)", level)
            if dimensions:
                page.wait_for_function("w => document.querySelector('#milkdrop-overlay').width > w", arg=dimensions[0])
            else:
                page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
            dimensions.append(canvas.evaluate("c => c.width"))
        select = panel(page, room)
        select.select_option("chrome")
        close_panel(page, room)
        expect_render(page, True)
        assert pixels(page) != first
        transport(page, room)
        expect_render(page, False)
        transport(page, room)
        expect_render(page, True)
        select = panel(page, room)
        select.select_option("off")
        close_panel(page, room)
        expect_render(page, False)
        assert page.evaluate("inteonAudioBands.read().playing"), "Disabling the visual interrupted playback"
        assert page.evaluate("localStorage.getItem('inteon.milkdrop.preset')") == "off"
        select = panel(page, room)
        select.select_option("chrome")
        page.reload(wait_until="domcontentloaded")
        assert panel(page, room).input_value() == "chrome", "Preset selection was lost on reload"
        print(f"{'mobile room' if room else 'desktop DJ'} passed; level 1/10 canvas widths {dimensions}")
    finally:
        context.close()


if __name__ == "__main__":
    address = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/").rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=True, args=["--mute-audio", "--enable-unsafe-swiftshader"])
        for mobile_room in (False, True):
            exercise(browser, address, mobile_room)
        browser.close()
