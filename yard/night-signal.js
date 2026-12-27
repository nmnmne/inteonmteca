import * as THREE from './vendor/three.module.js';

// A suspended sheet of light. Each sample stores an azimuth, a position across
// the sheet and a vertical displacement in degrees for the loose sparks.
export function createSignal(scene, camera, coarse) {
  const rows = coarse ? 18 : 25;
  const columns = coarse ? 1360 : 2030;
  const sparks = coarse ? 2550 : 4700;
  const count = rows * columns + sparks;
  const samples = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  let seed = 1405;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const loose = i >= rows * columns;
    samples[i * 3] = 3.2 * ((loose ? random() : (i % columns + .36 * random()) / columns) - .5);
    samples[i * 3 + 1] = loose ? random() : Math.floor(i / columns) / (rows - 1);
    samples[i * 3 + 2] = loose ? (random() < .72 ? 1 : -1) * (.2 + 13 * random() ** 1.65) : 0;
    phases[i] = random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(samples, 3));
  geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
  const uniforms = {
    clock: { value: 0 },
    energy: { value: 0 },
    density: { value: 1 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float phase;
      uniform float clock, energy, density;
      varying vec3 radiance;
      void main() {
        float u = position.x, v = position.y;
        bool loose = position.z != 0.;
        float w = clock * .22;
        float flutter = sin(137.3 * phase + clock * (.7 + phase));
        float sway = .054 * sin(w + v * 1.6);
        float a = u + sway;

        // The near and far edges drift out of phase. The fold in between
        // opens and closes, briefly concentrating several threads into one.
        float nearY = 27.1 + 3.1 * cos(7.5 * a + 1.12 - .5 * w)
                     - 1.6 * sin(13. * a + .66 * w);
        float farY = 33.4 - 5.3 * cos(10.2 * a - .16 + .6 * sin(w))
                   + 1.5 * sin(18.5 * a + .3 - .72 * w);
        float fold = sin(3.14159 * v) * (4.6 + 3.1 * cos(8.7 * a + .84 + w));
        float h = mix(nearY, farY, v) - fold
                + 1.15 * sin(6.28318 * v) * cos(9. * a - w)
                + .51 * sin(35. * a + 1.7 * w + 2. * v);
        h += energy * (1.7 * v + .85 * sin(14. * a + w + 3. * v));
        h -= 15. * smoothstep(.41, 1.12, abs(u));
        if (loose) {
          h += position.z + .85 * flutter;
          u += .009 * sin(12. * phase + w);
        }
        float az = u + .11;
        float el = radians(h + 9.7);
        vec3 dir = vec3(-cos(az) * cos(el), sin(el), -sin(az) * cos(el));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * (.81 + .19 * v), 1.);

        float pulse = .5 + .5 * cos(18. * u - 1.3 * clock + 4. * v);
        float edge = pow(abs(2. * v - 1.), 7.);
        float bead = .5 + .5 * cos(1010. * u + 2.5 * v - clock);
        float glow = .33 + .67 * bead;
        float hot = smoothstep(.91, 1., phase) * (.5 + .5 * flutter);
        float pink = smoothstep(.88, 1., v) * smoothstep(25., 35., h);
        vec3 tint = mix(vec3(.009,.55,1.), vec3(.045,.95,.93), pulse * .72);
        tint = mix(tint, vec3(1.,.28,.50), pink);
        tint = mix(tint, vec3(.79,.98,1.), hot * .72);
        float gain = (.16 + .28 * edge + .12 * pulse) * glow + (.45 + .9 * pink) * hot;
        float radius = 3.1 + .6 * edge + hot * (1.7 + pink);
        if (loose) {
          gain = (.05 + .41 * phase * phase + .74 * hot) * (.7 + .3 * flutter);
          radius = 3. + 2.2 * phase + hot;
        }
        radiance = tint * gain * (1. + energy * (.25 + .66 * pulse))
                 * (1. - smoothstep(.95, 1.6, abs(u)));
        gl_PointSize = radius * density;
      }`,
    fragmentShader: `
      varying vec3 radiance;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float r2 = dot(p,p);
        float light = exp(-8.5 * r2) + .11 * max(0., 1. - r2);
        gl_FragColor = vec4(radiance * light, 1.);
        #include <colorspace_fragment>
      }`
  });
  const signal = new THREE.Points(geometry, material);
  signal.name = 'night-signal';
  signal.frustumCulled = false;
  signal.renderOrder = -20;
  signal.userData.bakedShadowCaster = signal.userData.bakedShadowReceiver = false;
  signal.scale.setScalar(Math.min(240, camera.far * .89));
  signal.onBeforeRender = renderer => {
    const height = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    uniforms.density.value = THREE.MathUtils.clamp(height / (coarse ? 730 : 900), .78, 1.95);
  };
  scene.add(signal);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let previous = 0;
  function update(seconds, level = 0) {
    camera.getWorldPosition(signal.position);
    const dt = Math.max(0, seconds - previous);
    previous = seconds;
    uniforms.clock.value = reduced?.matches ? 0 : seconds;
    const volume = reduced?.matches ? 0 : THREE.MathUtils.clamp(level, 0, 1);
    const envelope = uniforms.energy;
    envelope.value = THREE.MathUtils.damp(envelope.value, volume, volume > envelope.value ? 8 : 3, dt);
  }
  update(0);
  return {
    update,
    dispose() {
      signal.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}
