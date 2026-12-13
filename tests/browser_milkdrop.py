"""Exercise the published MilkDrop interface using real playback and rendered canvas pixels."""
import json
import sys
from pathlib import Path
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
    dock = page.locator("#yard-dj-compact")
    if dock.get_attribute("data-ultra") is not None:
        recall = dock.locator(".compact-recall")
        # Focusing the fully faded dock recalls it. Enter expands the visible mini dock.
        recall.focus()
        if dock.get_attribute("data-ultra") is not None:
            recall.press("Enter")
        dock.locator(".compact-play").wait_for(state="visible")


def transport(page, room):
    if not room:
        wake_console(page)
    else:
        # HTMLMediaElement.paused changes before the queued media event.
        # Let the real event reach the controller before advancing virtual time.
        page.evaluate("""() => {
          const audio = document.getElementById('album-player');
          window.qaTransportReady = false;
          audio.addEventListener(audio.paused ? 'playing' : 'pause',
            () => { window.qaTransportReady = true; }, {once:true});
        }""")
    page.locator("#immersive-play" if room else ".compact-play").click()
    if room:
        page.wait_for_function("window.qaTransportReady")


def expect_render(page, active):
    page.wait_for_function("""wanted => {
        const canvas = document.querySelector('#milkdrop-overlay');
        const yard = document.querySelector('[data-yard-layer]');
        if (!canvas || !yard) return false;
        const rendering = document.documentElement.dataset.milkdropRendering === 'true';
        const scene = getComputedStyle(yard), overlay = getComputedStyle(canvas);
        const yardHidden = scene.visibility === 'hidden' || scene.display === 'none' || +scene.opacity === 0;
        const opaqueCanvas = +overlay.opacity === 1 && overlay.mixBlendMode === 'normal'
            && overlay.backgroundColor.startsWith('rgb(');
        return rendering === wanted && canvas.hidden !== wanted
            && (wanted ? yardHidden || opaqueCanvas : !yardHidden);
    }""", arg=active)


def advance(page, seconds):
    # Skip timers in this page only. Media elements, downloaded presets and WebGL
    # keep running in the real browser; give paint callbacks a turn after the jump.
    page.clock.fast_forward(seconds * 1000)
    page.clock.run_for(50)


def current_preset(page, previous=None, expected=None, timeout=30_000):
    page.wait_for_function("""([previous,expected]) => {
        const id = document.getElementById('milkdrop-overlay').dataset.preset;
        return id && (expected ? id === expected : id !== previous);
    }""", arg=[previous, expected], timeout=timeout)
    return page.locator("#milkdrop-overlay").get_attribute("data-preset")


def next_from_yard(page):
    canvas = page.locator("#milkdrop-overlay")
    previous = canvas.get_attribute("data-preset")
    page.evaluate("""() => {
        milkdropTestSample.firstAfterArrow = null;
        window.addEventListener('inteon-milkdrop-activity', () => {
            milkdropTestSample.firstAfterArrow = document.querySelector('#milkdrop-overlay').dataset.preset;
        }, {once: true});
    }""")
    # Hold just the JSON requested by this arrow. The page keeps painting, so a
    # stale frame would expose the old preset before the new response is available.
    held = []
    page.route("**/assets/milkdrop/presets/*.json", lambda route: held.append(route), times=1)
    page.locator("#milkdrop-next").click()
    page.clock.run_for(350)
    assert len(held) == 1, "The next preset was never requested"
    try:
        assert page.evaluate("milkdropTestSample.firstAfterArrow") is None, "A stale preset became visible during loading"
        assert canvas.is_hidden(), "The courtyard disappeared before the new preset arrived"
    finally:
        held[0].continue_()
    expect_render(page, True)
    preset = current_preset(page, previous=previous)
    assert page.evaluate("milkdropTestSample.firstAfterArrow") == preset
    return preset


def isolate_schedule(context):
    # Keep unrelated scheduled overlays clear of the transport while the clock jumps.
    context.add_init_script("""{
        const now = new Date();
        localStorage.setItem('inteonmteca-theme-duration', '604800000');
        localStorage.setItem('inteonmteca-theme-duration-day', `${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`);
        sessionStorage.setItem('inteon-interlude-next', String(now.getTime() + 604800000));
    }""")


def exercise(browser, url, room):
    context = browser.new_context(viewport={"width": 390, "height": 844} if room else {"width": 1280, "height": 720},
                                  is_mobile=room, has_touch=room, reduced_motion="reduce" if room else "no-preference")
    context.add_init_script(PROBE)
    isolate_schedule(context)
    page = context.new_page()
    page.clock.install()
    page.set_default_timeout(30_000)
    try:
        page.goto(urljoin(url, "listening-room.html") if room else url, wait_until="domcontentloaded")
        select = panel(page, room)
        assert select.input_value() == ("off" if room else "auto")
        catalog_path = Path(__file__).resolve().parents[1] / "assets/milkdrop/catalog.v1.json"
        catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
        presets = [entry["id"] for entry in catalog]
        assert len(presets) == len(set(presets)) == 7
        assert not {"off", "auto", "ribbons"}.intersection(presets)
        # The controller installs the fetched catalog in one pass after the two controls.
        page.wait_for_function("document.querySelector('#milkdrop-preset').options.length > 2")
        options = select.locator("option").evaluate_all("items => items.map(o => [o.value, o.label])")
        assert [value for value, label in options] == ["off", "auto", *presets], options
        assert [label for value, label in options[2:]] == [entry["label"] for entry in catalog], options

        page.evaluate("localStorage.setItem('inteon.milkdrop.preset', 'ribbons')")
        page.reload(wait_until="domcontentloaded")
        select = panel(page, room)
        assert select.input_value() == "off", "Retired preset must leave the overlay off"
        # A saved choice starts the first playing minute in the courtyard.
        select.select_option("auto")
        page.reload(wait_until="domcontentloaded")
        assert panel(page, room).input_value() == "auto"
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
        advance(page, 32)
        expect_render(page, False)
        transport(page, room)
        page.wait_for_function("!inteonAudioBands.read().playing")
        advance(page, 70)
        expect_render(page, False)
        transport(page, room)
        page.wait_for_function("inteonAudioBands.read().playing")
        advance(page, 17)
        expect_render(page, False)
        advance(page, 13)
        expect_render(page, True)
        first = current_preset(page)
        assert first in presets
        advance(page, 27)
        following = current_preset(page, previous=first)
        assert following in presets
        advance(page, 35)
        expect_render(page, False)
        assert page.evaluate("inteonAudioBands.read().playing"), "Returning to the yard stopped the music"

        select = panel(page, room)
        assert select.input_value() == "auto"
        old = next_from_yard(page)
        page.locator("#milkdrop-next").click()
        current_preset(page, previous=old)
        assert select.input_value() == "auto"
        page.locator("#milkdrop-prev").click()
        current_preset(page, expected=old)

        advance(page, 61)
        expect_render(page, False)
        page.locator("#milkdrop-prev").click()
        expect_render(page, True)

        select.select_option("off")
        expect_render(page, False)
        select.select_option("auto")
        expect_render(page, True)
        assert current_preset(page) in presets
        select.select_option("off")
        expect_render(page, False)
        manual = presets[len(presets)//2]
        select.select_option(manual)
        expect_render(page, True)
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
        advance(page, 70)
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
