import * as THREE from './vendor/three.module.js';
import { createYardScene } from './scene.js?v=living-uralsk-1';
import { courtyardEffectSeconds, courtyardSunForLocation, solarLighting } from './solar-clock.js';
import { ambientOpeningView, createAutoWalk } from './auto-walk.js?v=crow-flock-1';
import { createCrowFlock } from './crow-flock.js';
import { createCrowStoryDeck } from './crow-story-deck.js';
import { createCrowModels } from './crow-models.js';
import { createCrowAuthority } from './crow-authority.js';
import { createCrowStreetAttention } from './crow-street-attention.js';
import { createYardTraffic } from './yard-traffic.js';
import { createYardNeighbours } from './yard-neighbours.js';
import { createResidentLayers } from './resident-layers.js';
import { addPuddles } from './puddles.js';
import { createSolarLighting } from './solar-lighting.js';
import { createCameraOptics } from './camera-optics.js';

const layoutURL = new URL('./data/site-layout.json?v=zhdanova-entrances-20261120', import.meta.url);
// A WebGL restart can rebuild the flock within the same page visit.
const cameraGreeting = {recipientId:null};

function releaseScene(scene) {
  const resources = new Set();
  scene.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    if (object.isInstancedMesh) resources.add(object);
    if (!object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) resources.add(value);
      }
    }
  });
  for (const resource of resources) resource.dispose();
  scene.clear();
}

// Submit the shaders in one batch while the time-of-day poster is still up.
// Poll the renderer's programs so a lost context can cancel the wait before
// the next driver query. The first draw remains a fallback on older drivers.
async function prepareShaders(renderer, optics, scene, camera, signal) {
  if (!renderer.extensions.has('KHR_parallel_shader_compile')) return;
  if (optics) optics.compile(scene, camera);
  else renderer.compile(scene, camera);
  const deadline = performance.now() + 2500;
  while (performance.now() < deadline && renderer.info.programs.some(program => !program.isReady())) {
    await new Promise(resolve => setTimeout(resolve, 16));
    signal.throwIfAborted();
  }
}

export function advanceYardCamera(walk, edgeEffect, camera, dt, visibleSeconds, reducedMotion) {
  const pose = walk.update(dt * edgeEffect.passagePace);
  camera.position.set(pose.x, pose.y, pose.z);
  camera.rotation.set(pose.pitch, -pose.yaw, reducedMotion ? 0 : pose.roll, 'YXZ');
  edgeEffect.update(pose.x, pose.z, camera.position.y, visibleSeconds);
  // Keep the facade in view through the last ten centimetres of the crossing.
  const near = .025 + .075 * THREE.MathUtils.smootherstep(Math.abs(edgeEffect.facadeDistance), .10, .65);
  if (camera.fov !== pose.fov || camera.near !== near) {
    camera.fov = pose.fov;
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  return pose;
}

export async function startAmbientScene(canvas, { signal, onReady, onError, onFrame, clearView = false } = {}) {
  const lifetime = new AbortController();
  const compact = matchMedia('(max-width: 800px), (pointer: coarse)');
  const desktopPixels = [360000, 490000, 640000, 840000, 1100000, 1600000, 2300000, 4000000, 8200000, 13000000];
  const mobilePixels = [155000, 255000, 400000, 460000, 535000, 610000, 680000, 750000, 825000, 900000];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const frameMs = 1000 / (clearView ? 240 : 30);
  let renderer, yard, walk, flock, crowModels, camera, resizeObserver, ripplePuddles, solar, optics, graphicsLevel;
  let resident, crowAuthority, traffic, neighbours, streetAttention, setGardenQuality;
  let frame = 0, lastDraw = null, nextDraw = 0, nextDetail = 0, ready = false;
  let visibleSeconds = 0, maxBufferSize;
  const covered = () => document.documentElement.dataset.milkdropRendering === 'true';
  let animationTimeMs = null;
  let moreDetail = true, detailTask = null;
  const idle = typeof window.requestIdleCallback === 'function' && typeof window.cancelIdleCallback === 'function';

  function cancelDetail() {
    if (detailTask === null) return;
    if (idle) window.cancelIdleCallback(detailTask);
    else clearTimeout(detailTask);
    detailTask = null;
  }

  function queueDetail() {
    // Let the compositor present the completed frame before building meshes.
    // A deadline keeps the nearest facade progressing on busy touch devices.
    const expires = performance.now() + 160;
    function build(deadline) {
      detailTask = null;
      if (document.hidden || covered() || lifetime.signal.aborted) return;
      const remaining = expires - performance.now();
      if (remaining > 0 && deadline && !deadline.didTimeout && deadline.timeRemaining() < 4) {
        detailTask = window.requestIdleCallback(build, {timeout: Math.ceil(remaining)});
        return;
      }
      try {
        moreDetail = yard.loadNextDetail(walk.pose);
        solar.refreshGeometry();
        nextDetail = performance.now() + 800;
      } catch (error) {
        fail(error);
      }
    }
    detailTask = idle ? window.requestIdleCallback(build, {timeout: 160}) : setTimeout(build, 0);
  }

  function dispose() {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    signal?.removeEventListener('abort', dispose);
    window.removeEventListener('pagehide', dispose);
    window.removeEventListener('inteon-quality-change', resize);
    window.removeEventListener('inteon-milkdrop-activity', visibilityChanged);
    compact.removeEventListener('change', resize);
    document.removeEventListener('visibilitychange', visibilityChanged);
    canvas.removeEventListener('webglcontextlost', contextLost);
    cancelAnimationFrame(frame);
    cancelDetail();
    resizeObserver?.disconnect();
    solar?.dispose();
    optics?.dispose();
    crowModels?.dispose();
    resident?.dispose();
    yard?.roofPigeons.dispose();
    if (yard) releaseScene(yard.scene);
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
    yard = renderer = walk = flock = crowModels = null;
  }

  function fail(error) {
    if (lifetime.signal.aborted) return;
    dispose();
    onError?.(error);
  }

  function contextLost() {
    fail(new Error('WebGL context lost'));
  }

  function resize() {
    if (ready && covered()) return;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const mobile = compact.matches;
    const level = graphicsLevel = Math.max(1, Math.min(10, Math.round(Number(document.documentElement.dataset.graphicsLevel)) || (mobile ? 3 : 5)));
    yard.scene.userData.graphicsLevel = level;
    solar?.setQuality(level, mobile);
    setGardenQuality?.(level);
    // Render directly on modest phones. The lens otherwise stores color and
    // depth offscreen and samples them again across the whole display.
    if (level <= (mobile ? 3 : 2)) {
      optics?.dispose();
      optics = null;
    } else {
      optics ??= createCameraOptics(renderer);
    }
    // Share the existing quality meter with the mixer. Labels, hit targets and
    // waveforms keep their native resolution regardless of the 3D pixel budget.
    const budget = (mobile ? mobilePixels : desktopPixels)[level-1] * (clearView ? 1 : .37);
    const maxScale = clearView && level >= 8 ? (mobile ? [1.5, 1.75, 2] : [1.5, 2, 2.5])[level-8]
      : clearView && level >= 4 ? 1.35 : 1;
    const displayScale = level >= 8 && !mobile && clearView ? maxScale : devicePixelRatio || 1;
    const maxDimension = Math.min(renderer.capabilities.maxTextureSize, maxBufferSize);
    const ratio = Math.min(displayScale, maxScale, Math.sqrt(budget / (width*height)), maxDimension / Math.max(width,height));
    if (canvas.width === Math.floor(width*ratio) && canvas.height === Math.floor(height*ratio) && camera.aspect === width/height) return;
    renderer.setDrawingBufferSize(width, height, ratio);
    optics?.reset();
    camera.aspect = width / height;
    walk.pose.aspect = camera.aspect;
    camera.updateProjectionMatrix();
  }

  function queueDraw() {
    if (!frame && !document.hidden && !covered() && !lifetime.signal.aborted) frame = requestAnimationFrame(draw);
  }

  function visibilityChanged() {
    cancelAnimationFrame(frame);
    cancelDetail();
    frame = 0;
    lastDraw = null;
    optics?.reset();
    nextDraw = 0;
    if (!document.hidden && !covered()) resize();
    queueDraw();
  }

  function draw(now) {
    frame = 0;
    if (document.hidden || covered() || lifetime.signal.aborted) return;
    if (now + .25 >= nextDraw) {
      try {
        const elapsed = lastDraw === null ? 0 : (now - lastDraw) / 1000;
        if (clearView) window.inteonGraphicsQuality?.observeYardFrame?.(elapsed * 1000);
        const dt = Math.min(elapsed, .15);
        lastDraw = now;
        nextDraw = nextDraw && now < nextDraw + frameMs ? nextDraw + frameMs : now + frameMs;
        visibleSeconds += elapsed;
        // The camera, particles and bird gestures share a clock that never
        // catches up on missed frames. The sun still follows local time.
        animationTimeMs = animationTimeMs === null ? now : animationTimeMs + elapsed * 1000;
        yard.scene.userData.animationTimeMs = animationTimeMs;
        const pose = advanceYardCamera(walk, yard.edgeEffect, camera, dt, visibleSeconds, reducedMotion.matches);
        const epoch = Date.now();
        const weatherSeconds = reducedMotion.matches ? 0 : courtyardEffectSeconds(epoch - (now - animationTimeMs));
        solar.update(epoch, camera);
        if (yard.roofPigeons.group.visible) yard.roofPigeons.update(reducedMotion.matches ? 0 : dt, camera);
        crowAuthority.update(animationTimeMs, yard.scene.userData.virtuality < .12);
        const streetDt = reducedMotion.matches ? 0 : dt;
        traffic.update(streetDt, camera, graphicsLevel);
        neighbours.update(streetDt, camera, graphicsLevel);
        streetAttention(streetDt, yard.scene.userData.virtuality < .12 && !reducedMotion.matches);
        crowModels.update(flock.allBirds, dt, yard.scene.userData.virtuality, yard.scene.userData.solarLighting.daylight,
          reducedMotion.matches ? null : flock.keyStory, reducedMotion.matches ? null : flock.beacons, reducedMotion.matches, animationTimeMs);
        resident?.update(flock.visit, camera, yard.scene.userData.solarLighting.daylight,
          yard.scene.userData.virtuality, reducedMotion.matches ? 0 : dt);
        ripplePuddles(weatherSeconds);
        if (yard.scene.userData.grassWind) yard.scene.userData.grassWind.value = weatherSeconds;
        yard.scene.userData.updateLandscapingDetail?.(camera.position,graphicsLevel);
        if (optics) optics.render(yard.scene,camera,dt,graphicsLevel,reducedMotion.matches);
        else renderer.render(yard.scene,camera);
        onFrame?.(canvas, now, pose, flock);
        if (!ready) {
          ready = true;
          nextDetail = now + 700;
          onReady?.();
        } else if (moreDetail && detailTask === null && now >= nextDetail) {
          queueDetail();
        }
      } catch (error) {
        fail(error);
      }
    }
    queueDraw();
  }

  if (signal?.aborted) throw new DOMException('Walk cancelled', 'AbortError');
  signal?.addEventListener('abort', dispose, { once: true });
  window.addEventListener('pagehide', dispose, { once: true });
  try {
    const response = await fetch(layoutURL, { signal: lifetime.signal });
    if (!response.ok) throw new Error('Courtyard layout: ' + response.status);
    const layout = await response.json();
    lifetime.signal.throwIfAborted();
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: clearView && !compact.matches ? 'high-performance' : 'low-power' });
    const gl = renderer.getContext();
    maxBufferSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    camera = new THREE.PerspectiveCamera(64, 1, 0.1, 510);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const openingView = ambientOpeningView(layout, aspect);
    const residentVisits = Boolean(document.querySelector('.room-presence'));
    const allowCrowSignals = () => !reducedMotion.matches && (yard?.scene.userData.virtuality || 0)<.12;
    let storyStorage;
    try { storyStorage = window.localStorage; } catch { /* Stories can still play in this tab. */ }
    flock = createCrowFlock(layout, openingView, {residentVisits, cameraGreeting, storyDeck:createCrowStoryDeck(Math.random, storyStorage),
      crowTrees:() => allowCrowSignals() && yard?.scene.userData.crowTrees,
      allowKeyStory:allowCrowSignals, allowBeacons:allowCrowSignals});
    walk = createAutoWalk(layout, { openingView, flock });
    const lighting = solarLighting(courtyardSunForLocation(layout.origin, Date.now()));
    yard = createYardScene(layout, lighting, {
      progressive: true, origin: walk.update(0), passThroughBuildings: true,
    });
    setGardenQuality = yard.scene.getObjectByName('uralsk-courtyard')?.userData.setQuality;
    traffic = createYardTraffic(yard.scene, layout);
    neighbours = createYardNeighbours(yard.scene, layout);
    traffic.group.userData.dynamicYard = neighbours.group.userData.dynamicYard = true;
    streetAttention = createCrowStreetAttention(flock.allBirds, [...traffic.actors, ...neighbours.actors], layout.buildings);
    solar = createSolarLighting(renderer, yard, layout, {sampleSun:courtyardSunForLocation});
    solar.update(Date.now(), camera);
    crowModels = createCrowModels(yard.edgeEffect.wallContact, flock.allBirds.length - 1);
    crowModels.group.userData.visibleInBackstage = true;
    yard.scene.add(crowModels.group);
    crowAuthority = createCrowAuthority(flock);
    if (residentVisits) resident = createResidentLayers(yard.scene, canvas);
    ripplePuddles = addPuddles(yard.scene, layout);
    canvas.addEventListener('webglcontextlost', contextLost);
    resize();
    await prepareShaders(renderer, optics, yard.scene, camera, lifetime.signal);
    lifetime.signal.throwIfAborted();
    resize();
    resizeObserver = new ResizeObserver(() => {
      if (!lifetime.signal.aborted) resize();
    });
    resizeObserver.observe(canvas);
    window.addEventListener('inteon-quality-change', resize);
    window.addEventListener('inteon-milkdrop-activity', visibilityChanged);
    compact.addEventListener('change', resize);
    document.addEventListener('visibilitychange', visibilityChanged);
    queueDraw();
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
