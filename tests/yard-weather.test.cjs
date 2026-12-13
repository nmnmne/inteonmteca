const {test} = require('node:test');
const assert = require('node:assert/strict');

test('moving fronts share a normalized seasonal field across sound, precipitation and puddles', async () => {
  const {sampleWeather, weatherTexture} = await import('../yard/weather-field.js');
  const T = await import('../yard/vendor/three.module.js');
  const kinds = ['rain','snow','spring','summer','autumn'];
  const sample = {}, atWindow = new Set();
  for (let seconds = 0; seconds <= 240; seconds += 10) {
    const inYard = new Set();
    for (let x = -30; x <= 30; x += 3) for (let z = -30; z <= 30; z += 3) {
      assert.equal(sampleWeather(x,z,seconds,sample), sample);
      const weights = kinds.map(k => sample[k]);
      assert.ok(weights.every(w => w >= 0 && w <= 1));
      assert.ok(Math.abs(weights.reduce((n,w) => n+w)-1) < 1e-8);
      const core = weights.findIndex(w => w > .95);
      if (core >= 0) inYard.add(kinds[core]);
    }
    assert.equal(inYard.size,5, 'all five local seasons are present together');
    sampleWeather(0,0,seconds,sample);
    for (const kind of kinds) if (sample[kind] > .79) atWindow.add(kind);
  }
  assert.equal(atWindow.size,5,'each front passes a stationary listener');
  assert.equal(weatherTexture(T),weatherTexture(T),'the shaders share one static atlas');
});

test('touch and desktop render every seasonal front through one instanced draw, hidden outside the yard', async () => {
  const T = await import('../yard/vendor/three.module.js');
  const {addCourtyardWeather} = await import('../yard/courtyard-weather.js');
  const {weatherTexture} = await import('../yard/weather-field.js');
  const old = global.matchMedia;
  try {
    for (const compact of [false,true]) {
      global.matchMedia = query => ({matches: query.includes('pointer') && compact});
      const scene = new T.Scene();
      scene.userData.grassWind = {value:29};
      const pavement=new T.MeshStandardMaterial();
      addCourtyardWeather(scene,{},pavement);
      const shader={...T.ShaderLib.standard,uniforms:{}};
      pavement.onBeforeCompile(shader);
      assert.match(shader.fragmentShader,/\n[ \t]*#define STANDARD/,'the surface shader directive starts on its own line');
      const front=scene.getObjectByName('courtyard-weather-fronts');
      assert.equal(front.geometry.instanceCount,compact ? 830 : 1500);
      assert.equal(front.material.uniforms.weatherMap.value,weatherTexture(T));
      front.onBeforeRender();
      assert.equal(front.material.uniforms.seconds.value,29);
      scene.userData.virtuality=1;
      front.onBeforeRender();
      assert.equal(front.material.uniforms.visibility.value,0);
    }
  } finally {
    if (old === undefined) delete global.matchMedia;
    else global.matchMedia = old;
  }
});

test('clouds, precipitation and water resume on the same courtyard animation frame', async t => {
  const T = await import('../yard/vendor/three.module.js');
  const {addCourtyardClouds} = await import('../yard/clouds.js');
  const {addCourtyardWeather} = await import('../yard/courtyard-weather.js');
  const {addPuddles} = await import('../yard/puddles.js');
  const {addRoofWetness} = await import('../yard/roof-wetness.js');
  const {createCourtyardSky} = await import('../yard/sky.js');
  const oldMedia = global.matchMedia, motion = {matches:false};
  global.matchMedia = () => motion;
  t.after(() => oldMedia ? global.matchMedia = oldMedia : delete global.matchMedia);
  let wallMs = 10000;
  t.mock.method(performance,'now',() => wallMs);
  t.mock.method(T.TextureLoader.prototype,'load',() => new T.Texture());

  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  scene.background = new T.Color();
  const layout = {walkable:[[-1,-1],[1,-1],[1,1],[-1,1]]};
  const roof = new T.MeshStandardMaterial();
  addCourtyardClouds(scene);
  addCourtyardWeather(scene,layout);
  createCourtyardSky(scene);
  const updatePuddles = addPuddles(scene,layout);
  addRoofWetness(scene,{flat:roof});
  const clouds = scene.getObjectByName('courtyard-cloud-banks');
  const rain = scene.getObjectByName('courtyard-weather-fronts');
  const water = scene.getObjectByName('courtyard-puddles');
  const sky = scene.getObjectByName('courtyard-sky');
  const cloudShader = {...T.ShaderLib.basic,uniforms:{}}, roofShader = {...T.ShaderLib.standard,uniforms:{}};
  clouds.material.onBeforeCompile(cloudShader);
  roof.onBeforeCompile(roofShader);
  function checkFrame(ms) {
    updatePuddles(17);
    clouds.onBeforeRender();
    rain.onBeforeRender();
    sky.onBeforeRender(null,scene,camera);
    for (const clock of [water.material.uniforms.motionSeconds,rain.material.uniforms.motionSeconds,
      cloudShader.uniforms.cloudSeconds,roofShader.uniforms.roofMotionSeconds]) assert.equal(clock.value,ms/1000);
    assert.deepEqual(sky.material.uniforms.airRotation.value.toArray(),[Math.cos(ms*.00000076),Math.sin(ms*.00000076)]);
  }
  checkFrame(wallMs); // Standalone yard uses its own clock.
  scene.userData.animationTimeMs = 0;
  checkFrame(0);
  scene.userData.animationTimeMs = 3000;
  checkFrame(3000);
  wallMs += 60000;
  checkFrame(3000); // A minute passed in MilkDrop.
  scene.userData.animationTimeMs += 16;
  checkFrame(3016);
  motion.matches = true;
  checkFrame(0);
});

test('precipitation lands on the flat deck and gable, leaving the street and footprint recess open', async () => {
  const {precipitationRoofs} = await import('../yard/roof-precipitation.js');
  const layout = {
    buildings:[{heightM:14, footprint:[[0,0],[8,0],[8,3],[3,3],[3,8],[0,8]]}],
    utilityStructures:[{role:'electric-kiosk',heightM:3,footprint:[[11,0],[15,0],[15,8],[11,8]]}],
  };
  const {texture,scale,bounds} = precipitationRoofs(layout);
  const {data,width,height} = texture.image;
  const altitude = (x,z) => {
    const i = Math.floor((x - bounds.x) * bounds.z * width);
    const j = Math.floor((z - bounds.y) * bounds.w * height);
    return data[j * width + i] * scale / 255;
  };
  assert.ok(Math.abs(altitude(1,6) - 14.05) < .06);
  assert.equal(altitude(6,6),0);
  assert.equal(altitude(9,2),0);
  assert.ok(altitude(13,4) > altitude(11.2,4) + .45);
  assert.ok(altitude(11.2,4) >= 3);
  texture.dispose();
});
