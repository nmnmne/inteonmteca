/* Project the three MilkDrop presets over the scene, using the player's existing mix. */
(() => {
  'use strict';
  const canvas = document.getElementById('milkdrop-overlay');
  const transport = window.DJEngine?.visuals || document.getElementById('album-player');
  const editor = window.InteonSoundControls?.editor();
  if (!canvas || !transport || !editor || !window.InteonMilkDropRenderer) return;

  const presets = ['tunnel', 'chrome', 'ribbons'];
  const preference = 'inteon.milkdrop.preset';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const row = document.createElement('div');
  row.className = 'sound-preset-row milkdrop-setting';
  row.innerHTML = `<label for="milkdrop-preset">MilkDrop</label>
    <select id="milkdrop-preset"><option value="off">Выключен</option>
      <option value="tunnel">Неоновый тоннель</option><option value="chrome">Жидкий хром</option>
      <option value="ribbons">Северное сияние</option></select>`;
  editor.append(row);
  const select = row.querySelector('select');
  const valid = value => value === 'off' || presets.includes(value);
  let choice;
  try { choice = localStorage.getItem(preference); } catch {}
  const selected = () => valid(choice) ? choice : reduced.matches ? 'off' : 'ribbons';

  let renderer = null, frame = 0, last = null, elapsed = 0;
  let departed = false, lost = false, unavailable = false, buffering = false;
  const bands = {bass: 0, mid: 0, treb: 0};
  const averages = {bass: .45, mid: .32, treb: .20};
  const scales = [.24, .32, .40, .49, .58, .67, .76, .84, .92, 1];
  const pixels = [.16, .28, .46, .74, 1.15, 1.75, 2.65, 4, 6.5, 12];

  function resize() {
    const level = Math.min(10, Math.max(1, window.inteonGraphicsQuality?.level ?? 4)) - 1;
    const width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
    const scale = Math.min(Math.min(window.devicePixelRatio || 1, 3) * scales[level],
      Math.sqrt(pixels[level] * 1e6 / (width * height)));
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }

  function show(active) {
    if (active === !canvas.hidden) return;
    canvas.hidden = !active;
    if (active) root.dataset.milkdropRendering = 'true';
    else delete root.dataset.milkdropRendering;
    window.dispatchEvent(new Event('inteon-milkdrop-activity'));
  }

  function shouldDraw() {
    return !departed && !document.hidden && !lost && !unavailable && !buffering &&
      selected() !== 'off' && !transport.paused && !transport.ended;
  }

  function fail() {
    unavailable = true;
    select.add(new Option('WebGL недоступен', 'unavailable'));
    select.value = 'unavailable';
    select.disabled = true;
    renderer?.dispose(); renderer = null;
    show(false);
  }

  function normalizeBand(key, value, weight) {
    averages[key] += (value - averages[key]) * weight;
    const ratio = value / Math.max(.18, averages[key]);
    return Math.min(2, ratio * ratio);
  }

  function draw(now) {
    frame = 0;
    if (!shouldDraw()) { last = null; show(false); return; }
    const dt = last === null ? 0 : Math.min(.08, (now - last) / 1000);
    last = now; elapsed += dt;
    const audio = window.inteonAudioBands.read(), weight = 1 - Math.exp(-dt / 2.8);
    bands.bass = normalizeBand('bass', audio.bass, weight);
    bands.mid = normalizeBand('mid', audio.mid, weight);
    bands.treb = normalizeBand('treb', audio.high, weight);
    if (!renderer.render(presets.indexOf(selected()), elapsed, dt, bands)) {
      // The loss event is dispatched after the draw which noticed it.
      if (!renderer || !canvas.getContext('webgl')?.isContextLost()) fail();
      return;
    }
    show(true);
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    if (!unavailable) select.value = selected();
    if (!shouldDraw()) {
      cancelAnimationFrame(frame); frame = 0; last = null; show(false);
      if (selected() === 'off') { renderer?.dispose(); renderer = null; }
      return;
    }
    if (!renderer) {
      resize();
      renderer = window.InteonMilkDropRenderer.create(canvas);
      if (!renderer) { fail(); return; }
    }
    if (!frame) frame = requestAnimationFrame(draw);
  }

  select.addEventListener('change', () => {
    if (!valid(select.value)) return;
    choice = select.value;
    try { localStorage.setItem(preference, choice); } catch {}
    sync();
  });
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) { choice = event.newValue; sync(); }
  });
  transport.addEventListener('playing', () => { buffering = false; sync(); });
  transport.addEventListener('waiting', () => { buffering = true; sync(); });
  for (const event of ['pause', 'ended', 'emptied']) transport.addEventListener(event, sync);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  window.addEventListener('pagehide', () => { departed = true; sync(); });
  window.addEventListener('pageshow', () => { departed = false; sync(); });
  const resizeIfActive = () => { if (renderer) resize(); };
  window.addEventListener('resize', resizeIfActive);
  window.addEventListener('inteon-quality-change', resizeIfActive);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); lost = true; renderer = null; sync();
  });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; sync(); });
  sync();
})();
