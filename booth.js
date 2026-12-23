(() => {
  "use strict";

  const glyphs = {
    mixer: '<path d="M5 3v6m0 4v8M12 3v12m0 4v2m7-18v2m0 4v12M2 9h6v4H2zm7 6h6v4H9zm7-10h6v4h-6z"/>',
    close: '<path d="M5 5l14 14m0-14L5 19"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    play: '<path fill="currentColor" d="M6 4.5q0-2 2-1l12 7.5q1.5 1 0 2L8 20.5q-2 1-2-1z"/>',
    pause: '<path d="M8 5v14m8-14v14" stroke-width="5"/>',
    cue: '<path d="M4 5v14M19 5L8 12l11 7z"/>',
    check: '<path d="M4 13l5 5L20 6"/>',
  };
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true">${glyphs[key]}</svg>`;
  const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const clamp = (x, max) => Math.min(max, Math.max(0, x));
  const letters = "ABCD";
  let loading, active;

  // Keep the 63 full-resolution waveforms off the chat page's startup path.
  function loadAnalysis() {
    if (window.loadAlbumAnalysis) return Promise.resolve(window.loadAlbumAnalysis()).catch(() => {});
    if (!loading) loading = new Promise(resolve => {
      const script = document.createElement("script");
      script.src = "album-analysis.js";
      script.onload = resolve;
      script.onerror = () => { loading = null; resolve(); };
      document.head.append(script);
    });
    return loading;
  }

  function drawWave(deck) {
    const canvas = deck.wave;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.fillStyle = getComputedStyle(canvas).getPropertyValue("--accent");
    const peaks = deck.analysis?.peaks;
    if (!peaks?.length) {
      ctx.fillRect(0, h / 2, w, 2);
      return;
    }
    const step = w > 320 ? 3 : 2;
    for (let x = 0; x < w; x += step) {
      let peak = 0;
      const end = clamp(Math.ceil((x + step) / w * peaks.length), peaks.length);
      for (let n = Math.floor(x / w * peaks.length); n < end; n++) peak = Math.max(peak, peaks[n]);
      const height = Math.max(2, peak * (h - 4));
      ctx.fillRect(x, (h - height) / 2, step - 0.75, height);
    }
  }

  function deckTemplate(letter) {
    return `
      <section class="bt-deck" aria-label="Дека ${letter}">
        <button class="bt-track" aria-label="Выбрать трек для деки ${letter}">
          <strong>${letter}</strong><span><b></b><small></small></span>${icon("list")}
        </button>
        <div class="bt-wave">
          <canvas aria-hidden="true"></canvas>
          <span class="bt-cuemark"></span>
          <input type="range" min="0" max="10000" value="0" aria-label="Позиция ${letter}">
        </div>
        <div class="bt-time"><span></span><b></b><span></span></div>
        <div class="bt-well">
          <div class="bt-disc" title="Крути пластинку для точной перемотки" aria-hidden="true">
            <div class="bt-grooves"><div class="bt-spin">
              <div class="bt-sticker"><b>${letter}</b><span>inteonmteca</span></div>
            </div></div>
          </div>
        </div>
        <div class="bt-knobs">
          <label>Громкость <span></span>
            <input type="range" min="0" max="100" step="1" aria-label="Громкость ${letter}">
          </label>
          <label>Темп <span></span>
            <input type="range" min="-16" max="16" step=".1" value="0" aria-label="Темп ${letter}">
          </label>
        </div>
        <div class="bt-transport">
          <button class="bt-cue">${icon("cue")} CUE</button>
          <button class="bt-play"></button>
        </div>
      </section>`;
  }

  window.openBooth = function openBooth({ tracks, audio, index, onClose }) {
    if (active || !tracks.length) return;
    const pane = document.createElement("dialog");
    pane.className = "bt-booth";
    pane.setAttribute("aria-label", "Пульт");
    pane.innerHTML = `
      <header class="bt-head">
        <div class="bt-title">${icon("mixer")} <b>Пульт</b></div>
        <div class="bt-switch">
          <div aria-label="Количество дек" role="group">
            <button aria-pressed="true" aria-label="Две деки">2<span> деки</span></button>
            <button aria-pressed="false" aria-label="Четыре деки">4<span> деки</span></button>
          </div>
          <div class="bt-pairs" aria-label="Показать деки" role="group">
            <button aria-pressed="true">A B</button><button aria-pressed="false">C D</button>
          </div>
        </div>
        <button class="bt-close" aria-label="Вернуться к плееру">${icon("close")}</button>
      </header>
      <div class="bt-decks">${[...letters].map(deckTemplate).join("")}</div>
      <div class="bt-cross">
        <span>A</span><input type="range" min="-100" max="100" value="0" aria-label="Кроссфейдер"><span>B</span>
      </div>
      <dialog class="bt-library" aria-label="Выбор трека">
        <div><b></b><button class="bt-close" aria-label="Закрыть список">${icon("close")}</button></div>
        <input type="search" placeholder="Поиск по трекам" aria-label="Поиск по трекам">
        <div class="bt-songs"></div>
      </dialog>`;
    active = pane;
    const $ = sel => pane.querySelector(sel);
    const cross = $(".bt-cross input");
    const library = $(".bt-library");
    const pair = matchMedia("(max-width: 979px)");
    const signal = new AbortController();
    const fullscreenWasActive = !!document.fullscreenElement;
    const wasPlaying = !audio.paused && !audio.ended;
    const initialVolume = audio.muted ? 0 : audio.volume;
    let frame, four = false, page = 0, selected, focused = 0;
    document.body.append(pane);
    pane.showModal();
    // Keep the viewport-sized modal on browsers without native fullscreen.
    if (!fullscreenWasActive && document.fullscreenEnabled) {
      document.documentElement.requestFullscreen().then(() => {
        if (active !== pane && !active && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }).catch(() => {});
      document.addEventListener("fullscreenchange", () => {
        if (!document.fullscreenElement) close();
      }, { signal: signal.signal });
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    let context, master;
    if (Context) {
      try {
        context = new Context();
        master = context.createDynamicsCompressor();
        master.threshold.value = -3;
        master.knee.value = 3;
        master.ratio.value = 18;
        master.connect(context.destination);
        context.resume().catch(() => {});
      } catch {
        context?.close().catch(() => {});
        context = null;
      }
    }
    const resize = new ResizeObserver(entries => {
      for (const entry of entries) drawWave(decks.find(d => d.wave === entry.target));
    });
    const decks = [...pane.querySelectorAll(".bt-deck")].map((node, slot) => {
      const media = new Audio();
      media.preload = "none";
      let gain;
      if (context) {
        gain = context.createGain();
        context.createMediaElementSource(media).connect(gain).connect(master);
      }
      const [volume, tempo] = node.querySelectorAll(".bt-knobs input");
      const deck = {
        node, slot, media, gain, volume, tempo, letter: letters[slot],
        track: node.querySelector(".bt-track"), spin: node.querySelector(".bt-spin"),
        wave: node.querySelector("canvas"), position: node.querySelector(".bt-wave input"),
        marker: node.querySelector(".bt-cuemark"), times: node.querySelector(".bt-time"),
        play: node.querySelector(".bt-play"), cue: node.querySelector(".bt-cue"),
      };
      volume.value = initialVolume * 100;
      deck.track.onclick = () => showLibrary(deck);
      deck.play.onclick = () => {
        focused = slot;
        if (media.paused) start(deck);
        else media.pause();
      };
      deck.cue.onclick = () => {
        focused = slot;
        if (media.paused) deck.point = media.currentTime;
        else {
          media.pause();
          media.currentTime = deck.point;
        }
        updateTime(deck);
      };
      media.onplay = media.onpause = media.onended = () => updateTransport(deck);
      media.onerror = () => {
        if (active === pane && media.hasAttribute("src")) fail(deck);
      };
      media.ondurationchange = () => updateTime(deck);
      volume.oninput = tempo.oninput = () => setLevels(deck);
      tempo.ondblclick = () => { tempo.value = 0; setLevels(deck); };
      deck.position.oninput = () => {
        media.currentTime = duration(deck) * deck.position.value / 10000;
        updateTime(deck);
      };
      bindVinyl(deck, node.querySelector(".bt-disc"));
      resize.observe(deck.wave);
      return deck;
    });

    function duration(deck) {
      const seconds = deck.media.duration;
      return Number.isFinite(seconds) ? seconds : tracks[deck.index].duration || deck.analysis?.duration || 0;
    }
    function load(deck, i, time = 0) {
      deck.index = i;
      deck.point = 0;
      deck.tempo.value = 0;
      deck.media.pause();
      deck.media.src = tracks[i].audio;
      if (time) deck.media.currentTime = time;
      deck.track.querySelector("b").textContent = tracks[i].title;
      deck.track.querySelector("small").textContent = tracks[i].artist || "";
      deck.track.title = `Выбрать трек · ${tracks[i].title}`;
      updateTransport(deck);
      analyze(deck);
    }
    function analyze(deck) {
      deck.analysis = window.DJ_ANALYSIS?.[tracks[deck.index].audio];
      drawWave(deck);
      setLevels(deck);
      updateTime(deck);
    }
    function start(deck) {
      if (context?.state === "suspended") context.resume().catch(() => {});
      const media = deck.media;
      if (media.error) {
        media.load();
        setLevels(deck);
      }
      deck.track.querySelector("small").textContent = tracks[deck.index].artist || "";
      media.play().catch(error => {
        if (active === pane && error.name !== "AbortError") fail(deck);
      });
    }
    function fail(deck) {
      deck.media.pause();
      deck.track.querySelector("small").textContent = "Не удалось запустить";
      updateTransport(deck);
    }
    function updateTransport(deck) {
      const playing = !deck.media.paused;
      const action = playing ? "Пауза" : "Играть";
      deck.play.setAttribute("aria-label", `${action} ${deck.letter}`);
      deck.play.innerHTML = icon(playing ? "pause" : "play");
      deck.cue.title = playing ? "Вернуться к точке и остановить" : "Установить точку возврата";
      deck.cue.setAttribute("aria-label", `${deck.cue.title} · ${deck.letter}`);
      deck.node.classList.toggle("bt-running", playing);
      updateTime(deck);
    }
    function setLevels(d) {
      // Centre leaves both channels at unity. Fade out only the opposite side.
      const fade = Math.max(0, (d.slot % 2 ? -1 : 1) * cross.value / 100);
      d.level = fade === 1 ? 0 : d.volume.value / 100 * Math.cos(fade * Math.PI / 2);
      if (d.gain) d.gain.gain.setTargetAtTime(d.level, context.currentTime, .008);
      else d.media.volume = d.level;
      const shift = Number(d.tempo.value);
      d.media.playbackRate = 1 + shift / 100;
      d.volume.previousElementSibling.textContent = d.volume.value + "%";
      d.tempo.previousElementSibling.textContent = (shift > 0 ? "+" : "") + shift + "%";
      d.volume.style.setProperty("--fill", d.volume.value + "%");
      const bpm = d.analysis?.bpm;
      d.times.children[1].textContent = bpm ? (bpm * d.media.playbackRate).toFixed(1) + " BPM" : "";
    }
    function updateTime(d) {
      const elapsed = d.media.currentTime, end = duration(d);
      const progress = end ? clamp(elapsed / end, 1) : 0;
      const stamp = clock(elapsed);
      if (d.times.firstElementChild.textContent !== stamp) {
        d.times.firstElementChild.textContent = stamp;
        d.position.setAttribute("aria-valuetext", stamp);
      }
      if (d.times.lastElementChild.textContent !== clock(end)) d.times.lastElementChild.textContent = clock(end);
      d.position.value = progress * 10000;
      d.position.disabled = !end;
      d.wave.parentElement.style.setProperty("--position", progress * 100 + "%");
      d.marker.hidden = !d.point || !end;
      if (!d.marker.hidden) d.marker.style.left = d.point / end * 100 + "%";
      d.spin.style.transform = `rotate(${elapsed * 200}deg)`;
    }
    // 33⅓ rpm. Relative angle keeps the platter still until the hand moves.
    function bindVinyl(deck, disc) {
      let drag;
      const angle = e => Math.atan2(e.clientY - drag.y, e.clientX - drag.x);
      disc.onpointerdown = e => {
        if (drag || e.button !== 0 || !duration(deck)) return;
        const box = disc.getBoundingClientRect();
        drag = {
          x: box.x + box.width / 2, y: box.y + box.height / 2, pointer: e.pointerId,
          time: deck.media.currentTime, resume: !deck.media.paused,
        };
        drag.angle = angle(e);
        disc.setPointerCapture(e.pointerId);
        deck.media.pause();
      };
      disc.onpointermove = e => {
        if (drag?.pointer !== e.pointerId) return;
        const next = angle(e), delta = next - drag.angle;
        drag.angle = next;
        drag.time = clamp(drag.time + Math.atan2(Math.sin(delta), Math.cos(delta)) * .9 / Math.PI, duration(deck));
        deck.media.currentTime = drag.time;
        updateTime(deck);
      };
      disc.onlostpointercapture = e => {
        if (drag?.pointer !== e.pointerId) return;
        if (drag.resume && active === pane && !deck.node.hidden) start(deck);
        drag = null;
      };
    }
    function showLibrary(deck) {
      selected = deck;
      library.querySelector("b").textContent = "Дека " + deck.letter;
      library.style.setProperty("--accent", getComputedStyle(deck.node).getPropertyValue("--accent"));
      const search = library.querySelector("input");
      search.value = "";
      search.oninput = renderSongs;
      renderSongs();
      library.showModal();
      library.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
    }
    function renderSongs() {
      const list = $(".bt-songs");
      const query = library.querySelector("input").value.trim().toLowerCase();
      list.replaceChildren();
      tracks.forEach((song, i) => {
        const caption = [song.artist, song.title].filter(Boolean).join(" — ");
        if (!caption.toLowerCase().includes(query)) return;
        const row = document.createElement("button");
        row.innerHTML = `<small>${String(i + 1).padStart(2, "0")}</small><span></span>${selected.index === i ? icon("check") : ""}`;
        row.querySelector("span").textContent = caption;
        row.setAttribute("aria-current", selected.index === i);
        row.onclick = () => {
          library.close();
          focused = selected.slot;
          if (selected.index !== i) load(selected, i);
        };
        list.append(row);
      });
      if (!list.childElementCount) list.textContent = "Треков не найдено";
    }
    function showDecks() {
      pane.classList.toggle("bt-four", four);
      pane.querySelectorAll(".bt-switch button").forEach((btn, i) => {
        btn.setAttribute("aria-pressed", i < 2 ? i === Number(four) : i === page + 2);
      });
      for (const d of decks) {
        if (!four && d.slot >= 2) d.media.pause();
        d.node.hidden = four && pair.matches ? Math.floor(d.slot / 2) !== page : !four && d.slot >= 2;
        if (!d.node.hidden) updateTime(d);
      }
      cross.previousElementSibling.textContent = four ? "A+C" : "A";
      cross.nextElementSibling.textContent = four ? "B+D" : "B";
    }
    function tick() {
      for (const d of decks) if (!d.node.hidden && !d.media.paused) updateTime(d);
      frame = requestAnimationFrame(tick);
    }
    function close() {
      if (active !== pane) return;
      active = null;
      signal.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      const audible = decks.filter(d => !d.media.paused && !d.media.ended && d.level > 0);
      const best = audible.sort((a, b) => b.level - a.level || Number(b.slot === focused) - Number(a.slot === focused))[0];
      const chosen = best || decks[four || focused < 2 ? focused : 0];
      const state = { index: chosen.index, time: chosen.media.currentTime, playing: !!best };
      for (const { media } of decks) {
        media.pause();
        media.removeAttribute("src");
        media.load();
      }
      context?.close().catch(() => {});
      if (library.open) library.close();
      pane.close();
      pane.remove();
      if (!fullscreenWasActive && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      onClose(state);
    }
    pane.querySelectorAll(".bt-switch button").forEach((btn, i) => {
      btn.onclick = () => {
        if (i < 2) four = i === 1;
        page = i < 2 ? 0 : i - 2;
        showDecks();
      };
    });
    pair.addEventListener("change", showDecks, { signal: signal.signal });
    pane.onkeydown = event => event.stopPropagation();
    pane.oncancel = event => { event.preventDefault(); close(); };
    $(".bt-head .bt-close").onclick = close;
    $(".bt-library .bt-close").onclick = () => library.close();
    cross.oninput = () => decks.forEach(setLevels);
    cross.ondblclick = () => { cross.value = 0; cross.oninput(); };
    audio.pause();
    decks.forEach((deck, i) => load(deck, (index + i) % tracks.length, i === 0 ? audio.currentTime : 0));
    if (wasPlaying) start(decks[0]);
    showDecks();
    tick();
    if (decks.some(d => !d.analysis)) loadAnalysis().then(() => {
      if (active === pane) decks.forEach(analyze);
    });
  };
})();
