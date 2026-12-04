"""Exercise the living courtyard on the actual homepage in desktop and mobile Edge."""
import argparse
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


def observe(page, context):
    # Read the live simulation through Edge's debugger. This keeps production code
    # and module URLs unmodified, including on the public homepage.
    cdp = context.new_cdp_session(page)
    prototype = cdp.send("Runtime.evaluate", {"expression": "Array.prototype"})
    arrays = cdp.send("Runtime.queryObjects", {"prototypeObjectId": prototype["result"]["objectId"]})
    result = cdp.send("Runtime.callFunctionOn", {
        "objectId": arrays["objects"]["objectId"],
        "functionDeclaration": """function() {
            const birds = this.find(a => a[0]?.id === 0 && a[0].inParty &&
                a.length > 1 && Number.isFinite(a[1]?.wingPhase));
            const actors = this.find(a => a[0]?.kind === 'adult' &&
                a.some(actor => actor?.kind === 'dog') && a.some(actor => actor?.kind === 'cat'));
            if (!birds || !actors) return false;
            window.qaLiving = {birds, actors, frames: 0, cameraError: 0, yawError: 0,
                               peopleSeen: 0, companionsWatching: 0};
            return true;
        }""",
        "returnByValue": True,
    })
    assert result.get("result", {}).get("value"), result
    cdp.detach()
    page.evaluate("""async () => {
      const {Scene} = await import('./yard/vendor/three.module.js');
      const before = Scene.prototype.onBeforeRender;
      Scene.prototype.onBeforeRender = function(renderer, scene, camera, target) {
        if (this.userData.solarLighting && renderer.domElement.closest('[data-yard-layer]')) {
          const qa = window.qaLiving;
          if (!qa.traffic) {
            qa.traffic = this.getObjectByName('yard-traffic');
            qa.neighbours = this.getObjectByName('ural-yard-neighbours');
            qa.garden = this.getObjectByName('uralsk-courtyard');
            qa.weather = this.getObjectByName('courtyard-weather-fronts');
            qa.flock = this.getObjectByName('crow-flock');
            qa.cameraStart = camera.position.clone();
            qa.neighbourStart = qa.actors.map(actor => [actor.x, actor.z]);
            qa.cars = qa.traffic?.children.map(car => ({car, start:car.position.clone()}));
          }
          const leader = qa.birds[0];
          qa.cameraError = Math.max(qa.cameraError, Math.hypot(camera.position.x - leader.x,
            camera.position.y - leader.y, camera.position.z - leader.z));
          qa.yawError = Math.max(qa.yawError, Math.abs(camera.rotation.y + leader.yaw));
          qa.cameraTravel = qa.cameraStart.distanceTo(camera.position);
          const visiblePeople = qa.actors.filter(a => a.visible && (a.kind === 'adult' || a.kind === 'youth'));
          qa.peopleSeen = Math.max(qa.peopleSeen, visiblePeople.length);
          if (visiblePeople.filter(a => a.looking).length < visiblePeople.length / 2) qa.gazeShortfall = true;
          qa.companionsWatching = Math.max(qa.companionsWatching,
            qa.birds.slice(1).filter(b => Math.abs(b.streetLook) > .005).length);
          qa.detail = this.userData.detailLoading.status;
          qa.frames++;
        }
        return before.call(this, renderer, scene, camera, target);
      };
    }""")


def exercise(browser, url, mobile, screenshot_dir):
    device = "mobile" if mobile else "desktop"
    context = browser.new_context(viewport={"width": 390 if mobile else 1180, "height": 844},
                                  is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("response", lambda response: errors.append(f"{response.status} {response.url}")
            if "/yard/" in response.url and response.status >= 400 else None)
    def console_error(message):
        if message.type == "error" and any(term in message.text for term in
                ("THREE.WebGLProgram", "Shader Error", "VALIDATE_STATUS", "GL_INVALID")):
            errors.append(message.text[:500])
    page.on("console", console_error)
    try:
        page.goto(url, wait_until="domcontentloaded")
        page.locator('body[data-yard-backdrop="live"]').wait_for(timeout=90000)
        observe(page, context)
        page.wait_for_function("""() => {
          const q = qaLiving;
          return q.detail === 'ready' && q.companionsWatching && q.cameraTravel > .01 && q.peopleSeen &&
            q.cars?.length === 2 && q.cars.every(c => c.car.position.distanceTo(c.start) > .5) &&
            q.actors.some((a,i) => Math.hypot(a.x - q.neighbourStart[i][0], a.z - q.neighbourStart[i][1]) > .05);
        }""", timeout=90000)
        result = page.evaluate("""() => {
          const q = qaLiving;
          return {frames:q.frames, detail:q.detail, cars:q.cars.map(({car,start}) => [car.name, car.position.distanceTo(start)]),
            garden:q.garden?.userData.summary, weather:q.weather?.geometry.instanceCount,
            batches:q.neighbours?.children.map(mesh => mesh.name), birds:q.birds.length,
            actors:Object.fromEntries(['adult','youth','dog','cat'].map(kind =>
              [kind,q.actors.filter(a => a.kind === kind).length])),
            cameraError:q.cameraError, yawError:q.yawError, cameraTravel:q.cameraTravel,
            leaderStreetLook:q.birds[0].streetLook ?? null, flock:!!q.flock?.getObjectByName('crow-plumage'),
            visiblePeople:q.peopleSeen, gazeShortfall:!!q.gazeShortfall,
            companionsWatching:q.companionsWatching};
        }""")
        assert {car[0] for car in result["cars"]} == {"vaz-2109", "bmw-320-e36"}, result
        assert all(result["garden"][key] > 0 for key in ("trees", "shrubs", "benches", "fences")), result
        assert result["weather"] > 0 and result["flock"] and result["birds"] >= 2, result
        assert {"courtyard-pedestrians", "courtyard-dogs", "courtyard-cats"} <= set(result["batches"]), result
        assert all(result["actors"].values()) and not result["gazeShortfall"], result
        assert result["leaderStreetLook"] is None and max(result["cameraError"], result["yawError"]) < .00001, result
        assert not errors, errors
        print(device, json.dumps(result, ensure_ascii=False), flush=True)
        if screenshot_dir:
            screenshot_dir.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=screenshot_dir / f"living-yard-{device}.jpg", type="jpeg", quality=86)
            if not mobile:
                page.screenshot(path=screenshot_dir / "living-yard-scene.jpg", type="jpeg", quality=90,
                    style="[data-yard-layer]{z-index:2147483647!important;opacity:1!important;filter:none!important}")
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default=os.environ.get("INTEON_BASE_URL", "http://127.0.0.1:8080/"))
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=True, args=["--enable-unsafe-swiftshader"])
        for mobile in (False, True):
            exercise(browser, args.url, mobile, args.screenshots)
        browser.close()
