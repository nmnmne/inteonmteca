"""Verify 20% sound-reactive WebGL on covers and silent clips."""
import sys
import time

from playwright.sync_api import sync_playwright


CLIP_PRESETS = {
    "mandelbox", "bc-1a8f88f39a0bcd5794f3",
    "cc-8a230eddde305e04ce33", "fx-bloomwave",
}


# Sample the final draw before the browser discards the WebGL backbuffer. Read
# pixels only when armed so a slow software renderer still has time to play video.
PROBE = """(() => {
    const probe = window.clipProbe = {draws: 0, waveform: 0, armed: false};
    const read = AnalyserNode.prototype.getByteTimeDomainData;
    AnalyserNode.prototype.getByteTimeDomainData = function(data) {
        read.call(this, data);
        if (data.some(x => Math.abs(x - 128) > 2)) probe.waveform++;
    };
    const thumb = document.createElement('canvas');
    thumb.width = 64;
    thumb.height = 36;
    const ctx = thumb.getContext('2d', {willReadFrequently: true});
    for (const name of ['drawArrays', 'drawElements']) {
        const proto = WebGL2RenderingContext.prototype;
        const draw = proto[name];
        proto[name] = function(...args) {
            const result = draw.apply(this, args);
            if (this.canvas.id !== 'clip-milkdrop') return result;
            probe.draws++;
            if (!probe.armed || this.getParameter(this.FRAMEBUFFER_BINDING)) return result;
            ctx.drawImage(this.canvas, 0, 0, thumb.width, thumb.height);
            const data = ctx.getImageData(0, 0, thumb.width, thumb.height).data;
            let lit = 0, hash = 2166136261;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i+3] && Math.max(data[i], data[i+1], data[i+2]) > 12) lit++;
                for (let c = 0; c < 3; c++) hash = Math.imul(hash ^ data[i+c], 16777619);
            }
            if (lit >= 10 && hash !== probe.hash) {
                probe.hash = hash;
                probe.armed = false;
            }
            return result;
        };
    }
})();"""


def wait_until(page, predicate, arg=None):
    # Playwright's string-based wait_for_function uses eval, blocked on the album.
    deadline = time.monotonic() + 40
    while time.monotonic() < deadline:
        if page.evaluate(predicate, arg):
            return
        page.wait_for_timeout(80)
    raise AssertionError(f"Timed out waiting for {predicate[:100]} ({arg})")


def expect_cover(page):
    wait_until(page, """() => {
        const c = document.querySelector('#clip-milkdrop');
        const art = document.querySelector('#art');
        return !document.querySelector('#filmLayer video') && !art.hidden && c?.dataset.preset &&
            !c.hidden && +getComputedStyle(c).opacity === 0.2 &&
            Math.abs(c.clientWidth-art.clientWidth)<2 && Math.abs(c.clientHeight-art.clientHeight)<2;
    }""")
    page.evaluate("clipProbe.hash = null; clipProbe.armed = true")
    wait_until(page, "!clipProbe.armed")
    assert page.evaluate("!(/draft/i.test(document.title + document.body.innerText + navigator.mediaSession?.metadata?.album))")
    return page.locator("#clip-milkdrop").get_attribute("data-preset")


def expect_clip(page, mode):
    wait_until(page, """mode => {
        const v = document.querySelector('#filmLayer video');
        const c = document.querySelector('#screen canvas#clip-milkdrop');
        if (!v || v.dataset.scene !== mode || v.paused || v.seeking || v.readyState < 2 ||
            !v.videoWidth || +getComputedStyle(v).opacity !== 1 || !c?.dataset.preset) return false;
        const style = getComputedStyle(c);
        if (style.visibility !== 'visible' || style.pointerEvents !== 'none' ||
            style.mixBlendMode !== 'screen' || +style.opacity !== 0.2) return false;
        // The letterbox bars belong to the player. Keep them free of light.
        const box = v.getBoundingClientRect(), layer = c.getBoundingClientRect();
        const scale = Math.min(box.width / v.videoWidth, box.height / v.videoHeight);
        const w = v.videoWidth * scale, h = v.videoHeight * scale;
        return w > 0 && h > 0 && Math.abs(layer.width - w) < 1.5 && Math.abs(layer.height - h) < 1.5 &&
            Math.abs(layer.left - box.left - (box.width - w) / 2) < 1.5 &&
            Math.abs(layer.top - box.top - (box.height - h) / 2) < 1.5;
    }""", arg=mode)
    assert page.evaluate("""() => {
        const videos = document.querySelectorAll('video');
        return videos.length === 1 && videos[0].muted && videos[0].volume === 0;
    }""")
    page.evaluate("clipProbe.waveform = 0; clipProbe.hash = null")
    for _ in range(2):
        page.evaluate("clipProbe.armed = true")
        wait_until(page, "!clipProbe.armed")
    wait_until(page, "clipProbe.waveform > 0")
    return page.locator("#clip-milkdrop").get_attribute("data-preset")


def expect_stopped(page):
    # Allow a pending frame to finish, then check for work even on a hidden layer.
    page.wait_for_timeout(200)
    before = page.evaluate("clipProbe.draws")
    page.wait_for_timeout(500)
    assert page.evaluate("clipProbe.draws") == before, "MilkDrop still draws while inactive"


def exercise(browser, url, mobile):
    viewport = {"width": 390, "height": 844} if mobile else {"width": 1366, "height": 820}
    context = browser.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.add_init_script(PROBE)
    page.set_default_timeout(45_000)
    try:
        page.goto(url, wait_until="domcontentloaded")
        # Pick one recording with the most available clip types to exercise
        # every switch without replacing the underlying FLAC element.
        track, modes = page.evaluate("""() => INTEON_ALBUM.map((song, i) =>
            [i, ['video', 'cinema', 'ai'].filter(key => song[key])]
        ).sort((a, b) => b[1].length - a[1].length)[0]""")
        assert modes
        page.locator("#songs .row").nth(track).click()
        wait_until(page, "document.querySelector('#media audio').currentTime > 0.2")
        page.evaluate("clipProbe.audio = document.querySelector('#media audio')")
        assert page.evaluate("clipProbe.audio.currentSrc.endsWith('.flac')")
        presets = {"cover": expect_cover(page)}
        ids = page.evaluate("""async () => {
            const resource = performance.getEntriesByType('resource').find(
                item => new URL(item.name).pathname === '/assets/milkdrop/clip-presets.js');
            return (await import(resource.name)).clips.map(entry => entry.id);
        }""")
        assert len(ids) == len(CLIP_PRESETS) and set(ids) == CLIP_PRESETS, ids
        for mode in [*modes, "live", "audio"]:
            before = page.evaluate("clipProbe.audio.currentTime")
            page.locator(f'button[data-mode="{mode}"]').click()
            if mode in modes:
                presets[mode] = expect_clip(page, mode)
                if mode == modes[0]:
                    page.locator("#hit").click()
                    wait_until(page, "clipProbe.audio.paused && document.querySelector('video').paused")
                    expect_stopped(page)
                    page.locator("#hit").click()
                    expect_clip(page, mode)
            elif mode == "audio":
                assert expect_cover(page) in CLIP_PRESETS
            else:
                page.locator("#filmLayer video").wait_for(state="detached")
                page.locator("#clip-milkdrop").wait_for(state="hidden")
                expect_stopped(page)
            assert page.locator(f'button[data-mode="{mode}"]').get_attribute("aria-pressed") == "true"
            assert page.evaluate("""() => document.querySelectorAll('audio').length === 1 &&
                clipProbe.audio === document.querySelector('#media audio') &&
                !clipProbe.audio.muted && clipProbe.audio.volume > 0 && !clipProbe.audio.paused""")
            wait_until(page, "t => clipProbe.audio.currentTime > t", arg=before)
        assert set(presets.values()) <= CLIP_PRESETS, presets
        assert not errors, errors
        print("mobile" if mobile else "desktop", "20% MilkDrop, audio, pause, Live and FLAC passed", presets, flush=True)
    finally:
        context.close()


if __name__ == "__main__":
    address = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=True,
                                             args=["--mute-audio", "--enable-unsafe-swiftshader"])
        for mobile in (False, True):
            exercise(browser, address, mobile)
        browser.close()
