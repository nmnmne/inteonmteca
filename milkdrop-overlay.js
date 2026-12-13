// Play MilkDrop from the site's existing audio mix. The gallery never owns transport.
(() => {
  'use strict';
  let canvas = document.getElementById('milkdrop-overlay');
  const transport = window.DJEngine?.visuals || document.getElementById('album-player');
  const editor = window.InteonSoundControls?.editor();
  if (!canvas || !transport || !editor) return;

  const key = 'inteon.milkdrop.preset';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const row = document.createElement('div');
  row.className = 'milkdrop-setting';
  row.innerHTML = `<div class="sound-preset-row"><label for="milkdrop-preset">MilkDrop</label>
    <select id="milkdrop-preset"><option value="off">Выключен</option><option value="auto">Автосмена</option></select></div>
    <div class="milkdrop-transport"><button type="button" id="milkdrop-prev" aria-label="Предыдущий пресет" title="Предыдущий пресет">‹</button>
    <output id="milkdrop-now" aria-live="polite"></output>
    <button type="button" id="milkdrop-next" aria-label="Следующий пресет" title="Следующий пресет">›</button></div>
    <div class="milkdrop-library"><button type="button" id="milkdrop-pick" disabled>Выбрать анимации</button>
    <button type="button" id="milkdrop-reset" hidden>Вернуть все</button></div>
    <small>Во время музыки двор и MilkDrop сменяют друг друга каждую минуту.</small>`;
  editor.append(row);
  const select = row.querySelector('select'), status = row.querySelector('output');
  const prev = row.querySelector('#milkdrop-prev'), next = row.querySelector('#milkdrop-next');
  const pick = row.querySelector('#milkdrop-pick'), reset = row.querySelector('#milkdrop-reset');
  const picker = document.createElement('dialog');
  picker.id = 'milkdrop-picker';
  picker.setAttribute('aria-label', 'Выбор анимаций MilkDrop');
  picker.innerHTML = `<div class="milkdrop-picker-head"><span>MilkDrop</span><output id="milkdrop-index"></output>
    <button type="button" id="milkdrop-cancel" aria-label="Закрыть без сохранения">×</button></div>
    <div class="milkdrop-transport">
      <button type="button" id="milkdrop-back" aria-label="Предыдущая анимация">‹</button>
      <select aria-label="Посмотреть анимацию" id="milkdrop-browse"></select>
      <button type="button" id="milkdrop-forward" aria-label="Следующая анимация">›</button>
    </div>
    <div id="milkdrop-caption" role="status"></div>
    <div class="milkdrop-library"><button type="button" id="milkdrop-star" aria-pressed="false">☆ В избранное</button>
    <button type="button" id="milkdrop-save" disabled>Оставить выбранные</button></div>`;
  document.body.append(picker);
  const browse = picker.querySelector('select'), star = picker.querySelector('#milkdrop-star');
  const save = picker.querySelector('#milkdrop-save'), caption = picker.querySelector('#milkdrop-caption');
  const cycleSeconds = 24;
  const yardMs = 60000, showMs = 60000;
  let showing = false, remaining = yardMs, phaseTimer = 0, deadlineAt = 0;
  let choice = null;
  try { choice = localStorage.getItem(key); } catch {}
  let catalog = [], bank = [], lite = false, history = [], position = -1;
  let preview = null;
  let target = null, loaded = null, loading = null, engine = null;
  let frame = 0, last = null, age = 0, departed = false, buffering = false;
  let errorNote = '';
  const failed = new Set();

  function mode() {
    if (choice === 'ribbons' || choice === 'off') return 'off';
    if (choice === 'auto' || bank.some(item => item.id === choice)) return choice;
    return motion.matches ? 'off' : 'auto';
  }

  function store(value) {
    choice = value;
    try { localStorage.setItem(key, value); } catch {}
  }

  function controls() {
    const value = mode();
    select.value = value;
    prev.disabled = next.disabled = value === 'off' || bank.length < 2;
    const name = target ? [target.label, target.author].filter(Boolean).join(' · ') : '';
    let text = errorNote || (value === 'off' ? '' : name);
    if (lite && text && !errorNote) text += ' · Лёгкий режим';
    if (status.textContent !== text) status.textContent = text;
    status.title = text;
    row.querySelector('.milkdrop-transport').hidden = value === 'off';
  }

  function visibility(on) {
    canvas.hidden = !on;
    if (on === (root.dataset.milkdropRendering === 'true')) return;
    if (on) root.dataset.milkdropRendering = 'true';
    else delete root.dataset.milkdropRendering;
    window.dispatchEvent(new Event('inteon-milkdrop-activity'));
    if (on && !preview) startClock();
  }

  // Count visible playback only. During preset loading the yard stays live
  // until the first successful frame and the show gets its entire minute.
  function pauseClock() {
    if (!phaseTimer) return;
    clearTimeout(phaseTimer);
    remaining = Math.max(0, deadlineAt - performance.now());
    phaseTimer = 0;
  }

  function changeScene(show) {
    pauseClock();
    showing = show;
    remaining = show ? showMs : yardMs;
  }

  function startClock() {
    if (phaseTimer) return;
    deadlineAt = performance.now() + remaining;
    phaseTimer = setTimeout(() => {
      phaseTimer = 0;
      changeScene(!showing);
      sync();
    }, remaining);
  }

  function stopFrames() {
    pauseClock();
    cancelAnimationFrame(frame); frame = 0; last = null; visibility(false);
    delete canvas.dataset.preset;
  }

  function retireEngine() {
    stopFrames();
    if (engine) {
      // A canvas cannot switch between WebGL 2 and Canvas 2D contexts.
      const retired = canvas;
      canvas = retired.cloneNode(false);
      canvas.width = canvas.height = 1; delete canvas.dataset.preset;
      retired.replaceWith(canvas);
      engine.dispose(); engine = null;
    }
    loaded = loading = null;
  }

  function resize() {
    if (!engine || (!showing && !preview)) return;
    const level = Math.min(10, Math.max(1, window.inteonGraphicsQuality?.level ?? 4)) - 1;
    const scales = [.24,.32,.40,.49,.58,.67,.76,.84,.92,1];
    const pixels = [.16,.28,.46,.74,1.15,1.75,2.65,4,6.5,12];
    const width = Math.max(1, innerWidth), height = Math.max(1, innerHeight);
    const scale = Math.min(Math.min(devicePixelRatio || 1,3)*scales[level],
      Math.sqrt(pixels[level]*1e6/(width*height)));
    engine.resize(Math.max(1,Math.round(width*scale)), Math.max(1,Math.round(height*scale)));
  }

  function setTarget(entry) {
    target = entry; age = 0; errorNote = '';
    controls();
  }

  function extendHistory() {
    const round = bank.filter(entry => !failed.has(entry.id));
    if (!round.length) return;
    for (let i = round.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [round[i],round[j]] = [round[j],round[i]];
    }
    const opening = history.length ? -1 : round.findIndex(entry => entry.opening);
    if (opening > 0) {
      [round[0],round[opening]] = [round[opening],round[0]];
    } else if (round.length > 1 && round[0] === history.at(-1)) {
      [round[0],round[1]] = [round[1],round[0]];
    }
    history.push(...round);
    if (position >= 2*bank.length) {
      history.splice(0,bank.length); position -= bank.length;
    }
  }

  function step(direction, preview = false) {
    if (!bank.length || mode() === 'off') return;
    if (preview && !showing && !transport.paused) changeScene(true);
    if (mode() === 'auto') {
      if (direction < 0 && position <= 0) {
        const previous = bank.filter(entry => entry !== target && !failed.has(entry.id));
        if (!previous.length) return;
        history.unshift(previous[Math.floor(Math.random()*previous.length)]); position = 1;
      }
      if (position+direction >= history.length) extendHistory();
      position += direction;
      setTarget(history[position]);
    } else {
      const available = bank.filter(entry => !failed.has(entry.id));
      if (!available.length) return;
      const i = available.indexOf(target);
      const entry = available[(i + available.length + direction) % available.length];
      store(entry.id); setTarget(entry);
    }
    sync();
  }

  function applyMode() {
    history = []; position = -1;
    if (mode() === 'auto' && bank.length) { extendHistory(); position = 0; }
    setTarget(mode() === 'auto' ? history[position] : bank.find(entry => entry.id === mode()));
    sync();
  }

  const selectionKey = () => 'inteon.milkdrop.selection.' + (lite ? 'lite' : 'v1');

  function readSelection() {
    try {
      const saved = JSON.parse(localStorage.getItem(selectionKey()));
      if (Array.isArray(saved)) return catalog.filter(item => saved.includes(item.id));
    } catch {}
    return [];
  }

  function useSelection(entries) {
    bank = entries.length ? entries : catalog;
    // Never blend an excluded animation back into the next show.
    if ((loaded && !bank.includes(loaded)) || (loading && !bank.includes(loading))) retireEngine();
    pick.disabled = !bank.length;
    pick.textContent = 'Выбрать анимации · ' + bank.length + ' из ' + catalog.length;
    reset.hidden = bank.length === catalog.length;
    while (select.options.length > 2) select.remove(2);
    for (const entry of bank) select.add(new Option(entry.label,entry.id));
    applyMode();
  }

  function installBank(entries) {
    if (preview) dismissPicker();
    catalog = entries; failed.clear();
    useSelection(readSelection());
  }

  function saveSelection(entries) {
    let saved = true;
    try {
      if (entries.length && entries.length < catalog.length) {
        localStorage.setItem(selectionKey(), JSON.stringify(entries.map(entry => entry.id)));
      } else localStorage.removeItem(selectionKey());
    } catch { saved = false; }
    if (entries.length && catalog.some(item => item.id === choice) && !entries.some(item => item.id === choice)) {
      store('auto');
    }
    failed.clear();
    useSelection(entries);
    if (!saved) { errorNote = 'Выбор действует до закрытия страницы.'; controls(); }
  }

  function previewControls() {
    if (!preview) return;
    const marked = preview.keep.has(target.id);
    picker.querySelector('#milkdrop-index').textContent = (browse.selectedIndex + 1) + ' / ' + catalog.length;
    star.setAttribute('aria-pressed', String(marked));
    star.textContent = marked ? '★ В избранном' : '☆ В избранное';
    save.disabled = !preview.keep.size;
    save.textContent = preview.keep.size ? 'Оставить ' + preview.keep.size + ' из ' + catalog.length : 'Оставить выбранные';
    caption.textContent = errorNote || (transport.paused ? 'Включи музыку для просмотра' :
      loaded !== target ? 'Загрузка…' : target.author || 'MilkDrop');
  }

  function previewEntry(index) {
    browse.selectedIndex = (index + catalog.length) % catalog.length;
    const entry = catalog[browse.selectedIndex];
    failed.delete(entry.id);
    setTarget(entry);
    sync();
  }

  function dismissPicker() {
    preview = null;
    delete root.dataset.milkdropPicker;
    picker.close();
  }

  function finishPreview(apply) {
    if (!preview) return;
    const {keep, previous} = preview;
    dismissPicker();
    if (apply) saveSelection(catalog.filter(item => keep.has(item.id)));
    else {
      if (loaded && !bank.includes(loaded)) retireEngine();
      setTarget(previous); sync();
    }
  }

  pick.addEventListener('click', () => {
    pauseClock();
    preview = {previous:target, keep:new Set(bank.length === catalog.length ? [] : bank.map(item => item.id))};
    browse.replaceChildren(...catalog.map(item => new Option(item.label, item.id)));
    root.dataset.milkdropPicker = 'true';
    picker.showModal();
    previewEntry(Math.max(0, catalog.indexOf(target)));
  });
  browse.addEventListener('change', () => previewEntry(browse.selectedIndex));
  picker.querySelector('#milkdrop-back').onclick = () => previewEntry(browse.selectedIndex - 1);
  picker.querySelector('#milkdrop-forward').onclick = () => previewEntry(browse.selectedIndex + 1);
  picker.querySelector('#milkdrop-cancel').onclick = () => finishPreview(false);
  picker.addEventListener('cancel', e => { e.preventDefault(); finishPreview(false); });
  picker.addEventListener('close', () => { if (!picker.open) finishPreview(false); });
  picker.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.target === browse || !['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault(); previewEntry(browse.selectedIndex + (e.key === 'ArrowLeft' ? -1 : 1));
  });
  star.onclick = () => {
    const keep = preview.keep;
    if (keep.has(target.id)) keep.delete(target.id); else keep.add(target.id);
    previewControls();
  };
  save.onclick = () => finishPreview(true);
  reset.onclick = () => saveSelection([]);

  function fail(error, entry) {
    console.warn('MilkDrop:', error?.message || error);
    if (!lite && error?.kind === 'preset' && entry && !failed.has(entry.id)) {
      loaded = loading = null;
      stopFrames();
      failed.add(entry.id);
      if (preview) {
        errorNote = 'Пресет не загрузился. Выберите другой.'; previewControls(); return;
      }
      if (failed.size < bank.length) {
        if (mode() === 'auto') {
          const previouslyShown = history.slice(0, position).filter(item => !failed.has(item.id)).length;
          history = history.filter(item => !failed.has(item.id));
          position = previouslyShown - 1; step(1);
        } else {
          errorNote = 'Пресет не загрузился. Выберите другой.'; controls();
        }
        return;
      }
    }
    retireEngine();
    if (!lite) {
      lite = true;
      installBank(window.InteonMilkDropLite.catalog);
    } else {
      target = null; errorNote = 'Визуализация недоступна на этом устройстве.'; controls();
    }
  }

  function playing() {
    return target && !failed.has(target.id) && !departed && !document.hidden &&
      !buffering && (preview || mode() !== 'off') && !transport.paused && !transport.ended &&
      !document.body.classList.contains('is-interlude');
  }

  function draw(now) {
    frame = 0;
    if ((!showing && !preview) || !playing()) { stopFrames(); return; }
    const dt = last === null ? 0 : Math.max(0, (now-last)/1000);
    last = now;
    if (loaded) {
      try {
        if (engine.render(dt)) {
          canvas.dataset.preset = loaded.id; visibility(true);
          if (!preview && bank.length > 1 && mode() === 'auto' && loaded === target) {
            age += dt;
            if (age >= cycleSeconds) { step(1); return; }
          }
        }
      } catch (error) { fail(error,loaded); return; }
    }
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function sync() {
    previewControls();
    if (!playing()) {
      if (!preview && mode() === 'off') { changeScene(false); retireEngine(); }
      else stopFrames();
      return;
    }
    if (!showing && !preview) {
      if (frame || last !== null) stopFrames();
      startClock();
      return;
    }
    if (!engine) {
      try {
        engine = (lite ? window.InteonMilkDropLite : window.InteonMilkDropEngine).create(canvas);
      } catch (error) { fail(error); return; }
    }
    if (last === null) resize();
    if (!preview && root.dataset.milkdropRendering === 'true') startClock();
    if (loading !== target && (loading || loaded !== target)) {
      const owner = engine, wanted = target;
      loading = wanted;
      // Only blend two presets during a continuous show. When the yard is
      // visible an old preset must never become the new opening frame.
      owner.setPreset(wanted, loaded && !preview && !canvas.hidden ? 2 : 0).then(applied => {
        if (owner !== engine || loading !== wanted) return;
        loading = null;
        if (!applied) return;
        loaded = wanted; age = 0;
        sync();
      }).catch(error => {
        if (owner !== engine || loading !== wanted) return;
        loading = null; fail(error,wanted);
      });
    }
    if (!frame && loaded && (!canvas.hidden || loaded === target)) frame = requestAnimationFrame(draw);
  }

  select.addEventListener('change', () => {
    store(select.value);
    failed.delete(choice);
    if (choice !== 'off' && !showing && !transport.paused) changeScene(true);
    applyMode();
  });
  prev.addEventListener('click', () => step(-1, true));
  next.addEventListener('click', () => step(1, true));
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== selectionKey() && e.key !== null) return;
    if (preview) dismissPicker();
    if (e.key === key || e.key === null) choice = e.newValue;
    useSelection(readSelection());
  });
  motion.addEventListener('change', () => { if (!choice && !preview) applyMode(); });
  transport.addEventListener('playing', () => { buffering = false; sync(); });
  transport.addEventListener('waiting', () => { buffering = true; sync(); });
  for (const event of ['pause','ended','emptied']) transport.addEventListener(event,sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('inteon-interlude',sync);
  window.addEventListener('pagehide', () => { departed = true; sync(); });
  window.addEventListener('pageshow', () => { departed = false; sync(); });
  window.addEventListener('resize',resize);
  window.addEventListener('inteon-quality-change',resize);
  controls();
  const catalogRequest = new AbortController();
  const deadline = setTimeout(() => catalogRequest.abort(), 15000);
  fetch('/assets/milkdrop/catalog.v1.json', {signal: catalogRequest.signal})
    .then(response => { if (!response.ok) throw new Error('Каталог MilkDrop недоступен'); return response.json(); })
    .then(entries => { if (!entries.length) throw new Error('Каталог MilkDrop пуст'); installBank(entries); })
    .catch(error => fail(error))
    .finally(() => clearTimeout(deadline));
})();
