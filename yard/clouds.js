import * as THREE from './vendor/three.module.js';

// Distant banks anchored to the courtyard, including the low bank above the
// pedestrian link. Their height and apparent size persist when the camera turns.
export function addCourtyardClouds(scene) {
  const banks = [
    // azimuth, distance, altitude, breadth, height, mirrored
    [9,   292, 106, 268, 105, false],
    [56,  295, 104, 308, 129, true],
    [86,  322, 108, 156,  64, false],
    [117, 285,  95, 303, 121, false],
    [179, 305,  83, 287, 109, true],
    [217, 285, 112, 318, 152, false],
    [265, 300,  85, 185,  72, true],
    [318, 307, 113, 309, 138, false],
  ];
  const map = new THREE.TextureLoader().load(new URL('../assets/cotton-cloud.webp', import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  });
  const cloudSeconds = {value: 0};
  const sunDirection = {value:new THREE.Vector3(.5,.8,.2)}, daylight = {value:1};
  material.onBeforeCompile = shader => {
    shader.uniforms.cloudSeconds = cloudSeconds;
    shader.uniforms.cloudSun = sunDirection;
    shader.uniforms.cloudDay = daylight;
    shader.vertexShader = 'uniform float cloudSeconds; uniform vec3 cloudSun; varying vec2 cloudLight;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vec3 bank = instanceMatrix[3].xyz;
      float phase = dot(bank.xz, vec2(.021, .034));
      // Upper lobes shear downwind while the denser base holds its shape.
      float crown = smoothstep(.12, .94, uv.y);
      float billow = sin(uv.x * 7. + phase + cloudSeconds * .083);
      float drift = 11. * sin(cloudSeconds * .027 + bank.y * .012)
                  + 4. * sin(cloudSeconds * .041 + phase);
      vec2 sideways = instanceMatrix[0].xz;
      cloudLight = vec2(dot(normalize(sideways),cloudSun.xz), dot(normalize(bank),cloudSun));
      float along = dot(vec2(.91, .41), sideways) / dot(sideways, sideways);
      transformed.x += along * (drift + crown * (2.7 * billow + 1.8));
      transformed.y += crown * (.022 * billow + .009 * sin(uv.x * 12. - phase - cloudSeconds * .052));
      transformed.y += crown*(.08*sin(phase + uv.x*3.4) - .10);`);
    shader.fragmentShader = 'varying vec2 cloudLight; uniform float cloudDay;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `#include <map_fragment>
      float crest = smoothstep(.20,.87,vMapUv.y + (vMapUv.x-.5)*cloudLight.x*.40);
      float fringe = 1.-smoothstep(.15,.83,sampledDiffuseColor.a);
      float silver = (fringe+.16*crest)*smoothstep(.16,.98,cloudLight.y);
      vec3 shade = mix(vec3(.57,.69,.83),vec3(1.04,1.015,.98),crest);
      diffuseColor.rgb *= mix(vec3(1.),shade+vec3(.39,.30,.18)*silver,cloudDay);
      diffuseColor.a *= mix(.92,1.,crest);`);
  };
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 4);
  const clouds = new THREE.InstancedMesh(geometry, material, banks.length);
  const puff = new THREE.Object3D();
  banks.forEach(([azimuth, distance, altitude, width, height, mirrored], index) => {
    const angle = THREE.MathUtils.degToRad(azimuth);
    puff.position.set(18 + distance * Math.sin(angle), altitude, 3 + distance * Math.cos(angle));
    puff.rotation.y = angle + (mirrored ? 0 : Math.PI);
    puff.scale.set(width, height, 1);
    puff.updateMatrix();
    clouds.setMatrixAt(index, puff.matrix);
  });
  clouds.name = 'courtyard-cloud-banks';
  clouds.renderOrder = -10;
  clouds.userData.bakedShadowCaster = false;
  clouds.userData.bakedShadowReceiver = false;
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  clouds.onBeforeRender = () => {
    cloudSeconds.value = motion?.matches ? 0 : (scene.userData.animationTimeMs ?? performance.now()) / 1000;
    material.opacity = .94 * (1 - (scene.userData.virtuality || 0));
    const light = scene.userData.solarLighting;
    if (light) {
      material.color.copy(light.cloudColor);
      sunDirection.value.copy(light.direction);
      daylight.value = light.daylight;
    }
    else material.color.setRGB(0.83, 0.84, 0.87);
    material.color.lerp(scene.background, 0.17);
  };
  scene.add(clouds);
}
