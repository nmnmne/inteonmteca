"""Run after npm run build:bundle, or with --live after publishing."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import tempfile
import threading
import time
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
live = '--live' in sys.argv
production = 'https://inteonmteca.online'
out = Path(tempfile.mkdtemp(prefix='inteon-live-' if live else 'inteon-browser-'))
print(out, flush=True)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


if live:
    url = production + '/?check=' + str(time.time_ns())
else:
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/index.bundled.html'


def test(browser, width, height):
    mobile = width < 600
    ctx = browser.new_context(viewport={'width': width, 'height': height}, is_mobile=mobile, has_touch=mobile)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url[:110]}') if r.status >= 400 else None)
    page.on('console', lambda m: errors.append(m.text[:240])
            if m.type == 'error' or 'WebGL: INVALID_' in m.text else None)
    if not live:
        # Original album masters are outside the git checkout.
        page.route('**/media/chernovik/**', lambda r: r.fulfill(
            response=r.fetch(url=production + '/media/' + r.request.url.split('/media/')[1], timeout=90000)))
    page.set_default_timeout(45000)
    page.add_init_script("""
      window.mediaForTest=[];
      window.Audio=class extends Audio {
        constructor(...args){super(...args); window.mediaForTest.push(this)}
      };
    """)
    def shot(name):
        page.screenshot(path=out / f'{width}-{name}.png')

    def wait(expression, arg=None, timeout=45000):
        # wait_for_function uses eval, which the site's CSP forbids.
        until = time.monotonic() + timeout / 1000
        while time.monotonic() < until:
            if page.evaluate(expression, arg):
                return
            page.wait_for_timeout(120)
        raise AssertionError(expression)

    def ask(text, answer=''):
        n = page.locator('#messages .reply').count()
        page.fill('#prompt', text)
        page.press('#prompt', 'Enter')
        if answer:
            wait('n=>document.querySelectorAll("#messages .reply:not(.thinking)").length>n', arg=n, timeout=8000)
            result = page.locator('#messages .reply').last.inner_text()
            choices = (answer,) if isinstance(answer, str) else answer
            assert any(a.lower() in result.lower() for a in choices), (text, result)
        else:
            page.wait_for_timeout(300)
            assert page.locator('#messages .reply').count() == n, text

    def free_chat():
        page.click('#options')
        assert not page.is_checked('#free-chat') and not page.is_checked('#phone-chat')
        page.check('#free-chat')
        page.click('#prefs [data-close]')

    try:
        page.goto(url, wait_until='domcontentloaded')
        page.evaluate('async()=>{await window.inteonBrain();await document.fonts.ready}')
        wait('document.querySelector("#art").naturalWidth>0')
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        shot('welcome')
        assert not page.locator('#shell h1, .hints, footer').count()
        bar = page.locator('.mast .radio').bounding_box()
        assert bar['y'] == 0 and bar['height'] <= 50
        assert page.locator('#ask').bounding_box()['y'] > .8 * height
        assert not page.locator('#tracks').is_visible()
        ask('Вчера я был во дворе', 'один')
        ask('Нет', 'рядом')
        ask('Что это за двор?', 'Двор выдуман')
        free_chat()
        ask('Где находится этот двор?', 'по мотивам реальных мест')
        ask('Как выйти на улицу?', 'На улицу')
        ask('Как тебя зовут?', 'А ты звал?')
        ask('А я тебя не звал', 'Показалось.')
        ask('Что предлагаешь?', 'за хлебом')
        ask('У меня хлеб есть', 'Быстро мы.')
        shot('talk')
        ask('Посиди со мной', 'Молча или пару слов')
        ask('Молча')
        ask('ты мой раб', ('Вася', 'Командир', 'молотишь'))
        ask('Привет', '?')
        ask('Меня зовут Коля', 'Коля')
        ask('ыыы')
        ask('Что такое Linux?', 'ядро')
        ask('Как обучить нейросеть?', 'PyTorch')
        ask('А пример?', 'optimizer.step')
        assert page.locator('article a').count() == 3
        shot('answers')
        ask('А меня как зовут?', 'Коля')
        ask('А дальше?')
        page.reload(wait_until='domcontentloaded')
        assert not page.locator('article').count()
        free_chat()
        ask('Как меня зовут?', 'Коля')
        ask('О чём мы говорили про Linux?', 'ядро')
        page.click('#options')
        page.click('#clear')
        page.click('#clear')
        assert not page.locator('article').count()
        assert page.evaluate('!localStorage.getItem("inteon-memory-v1")')
        print(width, 'chat / memory / silence / links OK', flush=True)
        page.click('#now')
        assert page.locator('#songs button').count() == 64
        assert page.locator('#songs button b').nth(1).inner_text() == 'Матт — Никто не выходил'
        wait('document.getElementById("tracks").getBoundingClientRect().top===0')
        player = page.locator('#tracks').bounding_box()
        assert player['y'] == 0 and .55 < player['height'] / height < .62, player
        assert page.locator('#now').get_attribute('aria-expanded') == 'true'
        wait('document.getElementById("drawer-art").naturalWidth>0')
        ask('Как тебя зовут?', 'А ты звал?')
        assert page.locator('#tracks').is_visible()
        assert page.locator('#thread').bounding_box()['y'] >= player['height'] - 1
        shot('drawer')
        page.fill('#filter','Никто не выходил')
        assert page.locator('#songs button b').all_text_contents() == ['Матт — Никто не выходил']
        ask('Включи Матт — Никто не выходил', 'Никто не выходил')
        wait('document.getElementById("audio").currentTime>.15')
        wait('document.getElementById("drawer-art").naturalWidth>0')
        assert page.locator('#drawer-track').inner_text() == 'Никто не выходил'
        ask('Как называется этот трек?', 'Матт — Никто не выходил')
        page.fill('#filter','Recursive')
        page.locator('#songs button').first.click()
        wait('document.getElementById("audio").currentTime>.15')
        ask('Что играет?', 'Recursive')
        page.click('#drawer-toggle')
        assert page.evaluate('audio.paused')
        page.click('#drawer-toggle')
        wait('!audio.paused')
        page.click('#mixer')
        wait('window.mediaForTest[0].currentTime>.5 && !mediaForTest[0].paused')
        assert page.locator('.bt-deck:visible').count() == 2
        shot('mixer')
        page.click('[aria-label="Четыре деки"]')
        assert page.locator('.bt-deck:visible').count() == (2 if mobile else 4)
        if mobile:
            page.get_by_text('C D', exact=True).click()
            assert page.locator('.bt-deck').nth(3).is_visible()
            page.get_by_text('A B', exact=True).click()
        shot('four')
        page.locator('.bt-play').nth(1).click()
        wait('mediaForTest[1].currentTime>.3')
        page.locator('.bt-cross input').press('End')
        page.click('.bt-head .bt-close')
        wait('!audio.paused && audio.currentTime>.4 && mediaForTest.every(m=>m.paused)')
        assert page.locator('#drawer-track').inner_text() == 'pvvmb'
        print(width, 'music / mixer / two FLAC sources / handoff OK', flush=True)
        page.click('#tracks [data-close]')
        wait('document.getElementById("now").getAttribute("aria-expanded")==="false"')
        assert page.locator('#track').inner_text() == 'pvvmb'
        assert page.evaluate('!audio.paused')
        page.click('#outside')
        frame = page.frame_locator('#street iframe')
        frame.locator('html[data-yard-ready="true"]').wait_for(timeout=90000)
        assert not frame.locator('#location').count()
        assert frame.locator('title').text_content() == 'Ночной двор'
        assert page.locator('#street iframe').get_attribute('title') == 'Ночной двор'
        assert 'Вымышленный двор' in frame.locator('meta[name=description]').get_attribute('content')
        page.wait_for_timeout(4800)
        assert page.evaluate('!audio.paused && audio.currentTime>1')
        canvas = frame.locator('#yard-view')
        assert canvas.evaluate("""el=>{
            const scene=window.__yard.scene, wave=scene.getObjectByName('night-signal');
            return wave?.isPoints && wave.material.uniforms.energy.value>0
                && scene.userData.litWindows?.length>=2 && scene.getObjectByName('dew-on-leaves')?.isPoints
                && el.getContext('webgl2').getError()===0;
        }""")
        shot('street')
        x, yaw = canvas.evaluate('()=>[__yard.body.x,__yard.body.yaw]')
        if mobile:
            stick = frame.locator('#stick').bounding_box()
            mid = stick['x'] + stick['width']/2, stick['y'] + stick['height']/2
            page.mouse.move(*mid)
            page.mouse.down()
            page.mouse.move(mid[0],mid[1]-40)
        else:
            canvas.focus()
            page.keyboard.down('w')
        page.wait_for_timeout(600)
        if mobile:
            page.mouse.up()
        else:
            page.keyboard.up('w')
        assert canvas.evaluate('()=>__yard.body.x') < x-.05
        page.mouse.move(width/2,height/2)
        page.mouse.down()
        page.mouse.move(width/2+68,height/2)
        page.mouse.up()
        assert abs(canvas.evaluate('()=>__yard.body.yaw')-yaw) > .1
        frame.locator('#home').click()
        page.wait_for_selector('#street iframe', state='detached')
        page.click('#toggle')
        assert page.evaluate('audio.paused')
        assert not errors, errors
        print(width, 'street / music / return OK', flush=True)
    finally:
        if errors:
            print(errors, flush=True)
        shot('end')
        ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True, args=['--enable-unsafe-swiftshader'])
    for size in [(1440, 900), (390, 844)]:
        test(browser, *size)
    browser.close()
if not live:
    server.shutdown()
