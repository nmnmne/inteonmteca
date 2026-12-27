import * as THREE from './vendor/three.module.js';
import { createYardScene } from './scene.js';
import { createInputController } from './input-controller.js';
import { moveCircle } from './navigation.js';
import { createNightBoundary } from './night-boundary.js';
import { createAdaptiveQuality, createQualityMeter } from './quality.js';
import { createLight, createLens } from './street-light.js?v=projection1';
import { dressStreet } from './street-life.js?v=rain2';
import { createSignal } from './night-signal.js';
import { createRainMirror } from './night-water.js';
import { dressHouses } from './night-houses.js';
import { eveningGarden } from './night-garden.js';

const canvas = document.querySelector('#yard-view');
const status = document.querySelector('#status');
const home = document.querySelector('#home');
const stick = document.querySelector('#stick');
const turnBack = document.querySelector('#turn-back');
const coarse = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ratioCap = () => Math.min(devicePixelRatio, coarse ? 1.4 : 1.5, Math.sqrt(3200000 / (innerWidth * innerHeight)));

window.addEventListener('keydown', event => {
  if (event.code === 'Escape') home.click();
});

function controls(body) {
  const input = createInputController(window, { walkSpeed: 2.45, sprintSpeed: 5.2 });
  input.setMode('walking');
  let originYaw = body.yaw, originPitch = body.pitch;
  turnBack.onclick=()=>{
    const yaw=Math.atan2(39-body.x,body.z+2.5);
    const pitch=Math.atan2(116,Math.hypot(body.x-39,body.z+2.5));
    const look=input.mouseLook(0,0);
    originYaw=yaw-look.yaw;
    originPitch=pitch-look.pitch;
    body.yaw=yaw;
    body.pitch=pitch;
    canvas.focus({preventScroll:true});
  };
  for (const target of [canvas, stick]) {
    target.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const start = target === stick ? input.beginStick : input.beginLook;
      if (!start(e.pointerId, e.clientX, e.clientY)) return;
      target.setPointerCapture(e.pointerId);
      document.querySelector('#hint').hidden = true;
    });
    target.addEventListener('pointermove', e => {
      if (input.stick.id === e.pointerId) {
        const {x,z} = input.moveStick(e.pointerId, e.clientX, e.clientY, 42);
        stick.firstElementChild.style.transform = 'translate(' + 36*x + 'px,' + 36*z + 'px)';
      } else if (input.lookPointer.id === e.pointerId) {
        const view = input.moveLook(e.pointerId, e.clientX, e.clientY, coarse ? .0055 : .004);
        body.yaw = originYaw + view.yaw;
        body.pitch = Math.min(1.33, Math.max(-1.25, originPitch + view.pitch));
      }
    });
    const up = e => {
      if (target === stick) stick.firstElementChild.style.transform = '';
      input.endPointer(e.pointerId);
    };
    for (const name of ['pointerup','pointercancel','lostpointercapture']) target.addEventListener(name, up);
  }
  return input;
}

// Only read the same-origin player clock and its existing offline bass envelope.
function playbackMeter() {
  let player;
  try { if (window.parent !== window) player=window.parent.document.getElementById('audio'); }
  catch { /* The standalone walk also works without a player. */ }
  if (!player) return () => 0;
  let requested = false;
  return () => {
    if (player.paused || !(player.duration>0)) return 0;
    if (!requested) {
      requested=true;
      window.parent.loadAlbumAnalysis?.();
    }
    const envelope=window.parent.DJ_ANALYSIS?.[player.getAttribute('src')]?.bass;
    return envelope?.[Math.floor(player.currentTime/player.duration*envelope.length)] || 0;
  };
}

async function start() {
  const response = await fetch(new URL('./data/site-layout.json', import.meta.url));
  if (!response.ok) throw new Error('Missing courtyard layout');
  const layout = await response.json();
  // Face a second slatted bench towards the wet drive. The existing
  // furniture builder reads this same footprint as the collision code.
  layout.obstacles.push({kind:'bench',id:'street-bench-east',
    footprint:[[-1.89,11.02],[.91,9.39],[1.41,10.25],[-1.39,11.88]]});
  const portrait = innerWidth/innerHeight < .85;
  const body = {x:15.3,z:17.65,yaw:portrait ? -1.39 : -1.49,pitch:portrait ? .32 : .31};
  const renderer = new THREE.WebGLRenderer({canvas, powerPreference: 'high-performance'});
  const camera = new THREE.PerspectiveCamera(61, 1, .085, 300);
  const world = createYardScene(layout, undefined, {street: true, progressive: true, origin: {x:-4,z:12}});
  const {scene, roofPigeons} = world;
  scene.getObjectByName('uralsk-courtyard')?.userData.setQuality(coarse ? 2 : 5);
  dressStreet(world, layout, coarse);
  dressHouses(world, layout, coarse);
  const garden = eveningGarden(world,coarse);
  const light = createLight(world, renderer, coarse);
  const signal = createSignal(scene,camera,coarse);
  const mirror = createRainMirror(renderer,world,camera,coarse);
  const bass = playbackMeter();
  const lens = createLens(renderer, camera, scene, coarse);
  const boundary = createNightBoundary(world,layout,coarse);
  const collisions = {...layout, buildings:[]};
  const meter = createQualityMeter();
  const quality = createAdaptiveQuality(ratioCap(), coarse);
  const input = controls(body);
  const resize = (ratio = quality.resize(ratioCap())) => {
    camera.aspect = innerWidth/innerHeight;
    camera.fov = camera.aspect < .85 ? 87 : 76;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    lens.resize();
    mirror.resize();
  };
  resize();
  window.addEventListener('resize', () => resize());
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    delete document.documentElement.dataset.yardReady;
    status.hidden = false;
    status.textContent = 'Восстанавливаем изображение…';
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  let last = 0, lastDraw = 0, loading = true, ready = false, disposed = false, frame;
  let previousPose = '', steps = 0, sway = 0;
  function tick(now) {
    if (disposed || document.hidden) return;
    const dt = Math.min((now-last)/1000, .08);
    last = now;
    const {forward, strafe, speed} = input.sample();
    const sine = Math.sin(body.yaw), cosine = Math.cos(body.yaw);
    const moving = !!(forward || strafe);
    if (moving) {
      const step=speed*dt*boundary.pace;
      const dx = (sine*forward + cosine*strafe)*step;
      const dz = (-cosine*forward + sine*strafe)*step;
      const next = moveCircle(collisions, body.x, body.z, dx, dz, .31);
      steps += Math.hypot(next.x-body.x, next.z-body.z);
      Object.assign(body, next);
    }
    sway += ((moving && !reduced ? 1 : 0)-sway) * Math.min(1, dt*11);
    const pose = [body.x,body.z,body.yaw,body.pitch,canvas.width,canvas.height].join();
    const active = previousPose !== pose || sway > .01;
    if (active || loading || now-lastDraw > (reduced ? 750 : coarse ? 66 : 41)) {
      const bob=sway*(1-boundary.amount);
      camera.position.set(body.x, 1.61 + Math.sin(steps*8.6)*.021*bob, body.z);
      camera.rotation.set(body.pitch, -body.yaw, .003*Math.sin(steps*4.3)*bob, 'YXZ');
      const seconds=reduced ? 0 : now*.001;
      const level=reduced ? 0 : bass();
      boundary.update(camera,seconds,level);
      // Outside the last shell a visitor facing away sees only darkness.
      turnBack.hidden=!scene.userData.outsideOuterDome ||
        Math.cos(body.yaw-Math.atan2(39-body.x,body.z+2.5))>.52;
      if(boundary.amount<1){
        scene.userData.updateLandscapingDetail?.(camera.position, coarse ? 3 : 6);
        if (scene.userData.grassWind && !reduced) scene.userData.grassWind.value = seconds;
        roofPigeons.update(reduced ? 0 : Math.min(.1,(now-lastDraw)*.001),camera);
        light.update(body);
        signal.update(seconds,level);
        garden.update(seconds,level);
        mirror.render(seconds, loading || active);
      }
      lens.render(boundary);
      meter.tick(now);
      previousPose = pose;
      lastDraw = now;
      if (!ready) {
        document.documentElement.dataset.yardReady = 'true';
        status.hidden = true;
        ready = true;
        canvas.focus({preventScroll:true});
        window.dispatchEvent(new Event('inteon-yard-entered'));
      }
      if (loading) {
        loading = world.loadNextDetail(body);
        if (!loading) light.refresh();
      }
    }
    const ratio = quality.sample(now, active && !loading);
    if (ratio !== null) resize(ratio);
    frame = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    if (!document.hidden) {
      quality.reset();
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  });
  window.addEventListener('pagehide', e => {
    if (e.persisted) return;
    disposed = true;
    cancelAnimationFrame(frame);
    roofPigeons.dispose();
    mirror.dispose();
    garden.dispose();
    signal.dispose();
    boundary.dispose();
    lens.dispose();
    renderer.dispose();
  });
  window.__yard = { layout, body, renderer, scene, camera, meter, quality, boundary };
  tick(performance.now());
}
start().catch(error => {
  console.error(error);
  status.textContent = 'Двор не загрузился. Проверь соединение и поддержку WebGL 2.';
});
