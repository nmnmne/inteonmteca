// Butterchurn runs on demand. The only audio connection is a tap from the existing mix.
(() => {
  'use strict';
  const vendorUrl = '/assets/milkdrop/butterchurn-2.6.7.min.js';
  const glOptions = {alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false};
  let vendorLoad = null;

  function loadVendor() {
    const api = () => window.butterchurn?.default || window.butterchurn;
    if (api()?.createVisualizer) return Promise.resolve(api());
    if (!vendorLoad) {
      vendorLoad = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timer = setTimeout(fail, 15000);
        function fail() {
          clearTimeout(timer);
          script.remove();
          reject(new Error('Не удалось загрузить движок MilkDrop.'));
        }
        script.src = vendorUrl;
        script.onload = () => {
          clearTimeout(timer);
          if (api()?.createVisualizer) resolve(api());
          else fail();
        };
        script.onerror = fail;
        document.head.append(script);
      }).catch(error => { vendorLoad = null; throw error; });
    }
    return vendorLoad;
  }

  function presetError(error) {
    return Object.assign(new Error(error.message || 'Не удалось загрузить пресет.'), {kind: 'preset'});
  }

  async function fetchPreset(entry, request) {
    const timer = setTimeout(() => request.abort(), 15000);
    try {
      const url = new URL(entry.url, document.baseURI);
      if (url.origin !== location.origin || !url.pathname.startsWith('/assets/milkdrop/presets/')) {
        throw new Error('Неизвестный адрес пресета.');
      }
      const response = await fetch(url, {signal: request.signal, redirect: 'error'});
      if (!response.ok) throw new Error('Не удалось загрузить пресет: HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data?.shapes) || !Array.isArray(data?.waves)) throw new Error('Некорректный файл пресета.');
      return data;
    } catch (error) {
      throw presetError(error);
    } finally {
      clearTimeout(timer);
    }
  }

  function create(canvas, {sourceNode = () => window.inteonAudioBands?.source(), loadData = fetchPreset, readLevels} = {}) {
    let api = null, gl = null, visualizer = null, connected = null;
    let next = null, ready = false, disposed = false, request = null, waiting = 0;
    let width = canvas.width, height = canvas.height;

    function resize(w, h) {
      w = Math.max(1, Math.round(w));
      h = Math.max(1, Math.round(h));
      if (disposed || (width === w && height === h)) return;
      width = canvas.width = w;
      height = canvas.height = h;
      if (visualizer) visualizer.setRendererSize(w, h, mesh());
    }

    function mesh() {
      const x = width * height < 300000 ? 24 : width * height < 1100000 ? 36 : 48;
      return {meshWidth: x, meshHeight: Math.round(x * 0.75)};
    }

    function bind(source) {
      if (!visualizer) {
        visualizer = api.createVisualizer(source?.context ?? null, canvas,
          {width, height, pixelRatio: 1, textureRatio: 1, ...mesh()});
      }
      if (readLevels) return;
      if (connected === source) return;
      if (connected) visualizer.disconnectAudio(connected);
      connected = null;
      visualizer.connectAudio(source);
      connected = source;
    }

    function applyPreset() {
      const {data, seconds} = next;
      next = null;
      try {
        visualizer.loadPreset(data, ready ? seconds : 0);
        // 2.6.7 leaves compilation failures in the WebGL log instead of throwing.
        const {warpShader, compShader} = visualizer.renderer;
        for (const {shaderProgram} of [warpShader, compShader]) {
          if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
            throw new Error(gl.getProgramInfoLog(shaderProgram) || 'Шейдер пресета не скомпилировался.');
          }
        }
        ready = true;
      } catch (error) {
        ready = false;
        if (gl.isContextLost()) throw new Error('Потерян контекст WebGL 2.');
        throw presetError(error);
      }
    }

    async function setPreset(entry, blendSeconds = 2) {
      if (disposed) return false;
      gl ||= canvas.getContext('webgl2', glOptions);
      if (!gl || gl.isContextLost()) throw new Error('WebGL 2 недоступен.');
      request?.abort();
      const pending = request = new AbortController();
      next = null;
      try {
        const [loaded, data] = await Promise.all([loadVendor(), loadData(entry, pending)]);
        if (disposed || request !== pending) return false;
        api = loaded;
        next = {data, seconds: Math.max(0, blendSeconds)};
        const source = readLevels ? null : sourceNode();
        if (source || readLevels) {
          bind(source);
          applyPreset();
        }
        return true;
      } catch (error) {
        if (disposed || request !== pending) return false;
        throw error;
      } finally {
        if (request === pending) request = null;
      }
    }

    function render(deltaSeconds) {
      if (disposed || (!next && !ready)) return false;
      if (gl.isContextLost()) throw new Error('Потерян контекст WebGL 2.');
      const dt = Math.min(0.25, Math.max(1 / 360, deltaSeconds || 1 / 60));
      const source = readLevels ? null : sourceNode();
      if (!readLevels && (!source || source.context.state !== 'running')) {
        waiting += dt;
        if (waiting > 6) throw new Error('Нет сигнала с плеера.');
        return false;
      }
      waiting = 0;
      bind(source);
      if (next) applyPreset();
      try {
        visualizer.render({elapsedTime: dt, audioLevels: readLevels?.(dt)});
      } catch (error) {
        ready = false;
        if (gl.isContextLost()) throw new Error('Потерян контекст WebGL 2.');
        throw presetError(error);
      }
      return true;
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      request?.abort();
      if (connected) visualizer.disconnectAudio(connected);
      connected = null;
      // This release has no dispose API. Retire this canvas and its private GL resources.
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      visualizer = gl = next = null;
    }

    return {setPreset, resize, render, dispose};
  }

  window.InteonMilkDropEngine = Object.freeze({create});
})();
