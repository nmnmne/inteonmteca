"""Exercise the published MilkDrop interface using real playback and rendered canvas pixels."""
import sys
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright


# Capture the final draw while the WebGL backbuffer is readable. Also count non-silent
# waveform reads made by Butterchurn's analysers, separately from the site's FFT meters.
PROBE = """(() => {
  const sample = window.milkdropTestSample = {armed: false, value: null, waveformReads: 0};
  const getWaveform = AnalyserNode.prototype.getByteTimeDomainData;
  AnalyserNode.prototype.getByteTimeDomainData = function(data) {
    getWaveform.call(this, data);
    if (data.some(x => Math.abs(x - 128) > 2)) sample.waveformReads++;
  };
  function sampleFrame(canvas) {
    if (!sample.armed || canvas.id !== 'milkdrop-overlay') return;
    const thumbnail = document.createElement('canvas');
    thumbnail.width = 64; thumbnail.height = 32;
    const ctx = thumbnail.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(canvas, 0, 0, 64, 32);
    const pixels = ctx.getImageData(0, 0, 64, 32).data;
    let lit = 0, hash = 2166136261;
    for (let i=0; i<pixels.length; i+=4) {
      if (pixels[i+3] && Math.max(pixels[i],pixels[i+1],pixels[i+2]) > 12) lit++;
      for (let c=0; c<4; c++) hash = Math.imul(hash ^ pixels[i+c],16777619);
    }
    // Feedback presets may need a few frames to expose their first wave.
    if (lit >= 10) {
      sample.value = {hash:hash>>>0, lit};
      sample.armed = false;
    }
  }
  for (const context of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!context) continue;
    for (const name of ['drawArrays', 'drawElements']) {
      const draw = context.prototype[name];
      context.prototype[name] = function(...args) {
        const result = draw.apply(this, args);
        if (sample.armed && this.canvas.id === 'milkdrop-overlay' && !this.getParameter(this.FRAMEBUFFER_BINDING)) {
          sampleFrame(this.canvas);
        }
        return result;
      };
    }
  }
  const drawImage = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function(...args) {
    const result = drawImage.apply(this, args);
    if (sample.armed && this.canvas.id === 'milkdrop-overlay') sampleFrame(this.canvas);
    return result;
  };
})();"""


def pixels(page):
    page.evaluate("milkdropTestSample.value=null; milkdropTestSample.armed=true")
    page.wait_for_function("milkdropTestSample.value !== null")
    return page.evaluate("milkdropTestSample.value.hash")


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


def current_preset(page, previous=None, expected=None, timeout=30_000):
    page.wait_for_function("""([previous,expected]) => {
        const id = document.getElementById('milkdrop-overlay').dataset.preset;
        return id && (expected ? id === expected : id !== previous);
    }""", arg=[previous, expected], timeout=timeout)
    return page.locator("#milkdrop-overlay").get_attribute("data-preset")


def exercise(browser, url, room):
    context = browser.new_context(viewport={"width": 390, "height": 844} if room else {"width": 1280, "height": 720},
                                  is_mobile=room, has_touch=room, reduced_motion="reduce" if room else "no-preference")
    context.add_init_script(PROBE)
    page = context.new_page()
    page.set_default_timeout(30_000)
    try:
        page.goto(urljoin(url, "listening-room.html") if room else url, wait_until="domcontentloaded")
        select = panel(page, room)
        assert select.input_value() == ("off" if room else "auto")
        page.wait_for_function("document.querySelector('#milkdrop-preset').options.length >= 14")
        options = select.locator("option").evaluate_all("options => options.map(o=>o.value)")
        presets = [x for x in options if x not in ("off", "auto")]
        assert len(set(options)) == len(options) and {"off", "auto"} <= set(options)
        assert "ribbons" not in options

        page.evaluate("localStorage.setItem('inteon.milkdrop.preset', 'ribbons')")
        page.reload(wait_until="domcontentloaded")
        assert panel(page, room).input_value() == "off", "Retired preset must leave the overlay off"
        close_panel(page, room)
        if room:
            page.locator("#track-list").click(position={"x": 40, "y": 42})
        else:
            transport(page, room)
        page.wait_for_function("""() => {
            const s = window.inteonAudioBands?.read();
            return s?.playing && s.bass + s.mid + s.high > 0;
        }""")
        canvas = page.locator("#milkdrop-overlay")
        expect_render(page, False)
        assert canvas.is_hidden()
        page.evaluate("inteonGraphicsQuality.setManualLevel(2)")
        select = panel(page, room)
        select.select_option("auto")
        close_panel(page, room)
        expect_render(page, True)
        first = current_preset(page)
        assert first in presets
        if not room:
            following = current_preset(page, previous=first, timeout=60_000)
            assert following in presets

        select = panel(page, room)
        assert select.input_value() == "auto"
        old = current_preset(page)
        page.locator("#milkdrop-next").click()
        current_preset(page, previous=old)
        assert select.input_value() == "auto"
        page.locator("#milkdrop-prev").click()
        current_preset(page, expected=old)

        manual = presets[len(presets)//2]
        select.select_option(manual)
        current_preset(page, expected=manual)
        close_panel(page, room)
        css = canvas.evaluate("""c => {
            const b=c.getBoundingClientRect(), s=getComputedStyle(c);
            return [s.pointerEvents, s.zIndex, b.width, b.height, +s.opacity];
        }""")
        assert css[0] == "none" and css[1] != "auto" and min(css[2:4]) > 100 and css[4] > 0, css
        first_frame = pixels(page)
        page.wait_for_timeout(240)
        assert pixels(page) != first_frame, f"{manual} rendered a still frame"
        page.wait_for_function("milkdropTestSample.waveformReads > 4")
        select = panel(page, room)
        page.locator("#milkdrop-next").click()
        manual_next = current_preset(page, previous=manual)
        assert manual_next in presets and select.input_value() == manual_next
        close_panel(page, room)
        assert pixels(page) != first_frame
        select = panel(page, room)
        page.locator("#milkdrop-prev").click()
        current_preset(page, expected=manual)
        assert select.input_value() == manual
        close_panel(page, room)

        dimensions = []
        for level in (1, 7):
            page.evaluate("level => inteonGraphicsQuality.setManualLevel(level)", level)
            if dimensions:
                page.wait_for_function("w => document.querySelector('#milkdrop-overlay').width > w", arg=dimensions[0])
            else:
                page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
            dimensions.append(canvas.evaluate("c => c.width"))
        transport(page, room)
        expect_render(page, False)
        transport(page, room)
        expect_render(page, True)
        select = panel(page, room)
        select.select_option("off")
        close_panel(page, room)
        expect_render(page, False)
        assert page.evaluate("inteonAudioBands.read().playing"), "Disabling MilkDrop interrupted playback"
        assert page.evaluate("localStorage.getItem('inteon.milkdrop.preset')") == "off"
        select = panel(page, room)
        select.select_option(manual)
        page.reload(wait_until="domcontentloaded")
        assert panel(page, room).input_value() == manual, "Preset selection was lost on reload"
        print(f"{'mobile room' if room else 'desktop DJ'} passed; {len(presets)} presets, canvas widths {dimensions}", flush=True)
    finally:
        context.close()


if __name__ == "__main__":
    address = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/").rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=True, args=["--mute-audio", "--enable-unsafe-swiftshader"])
        for mobile_room in (False, True):
            exercise(browser, address, mobile_room)
        browser.close()
