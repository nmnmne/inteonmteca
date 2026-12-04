// The three presets have an empty MilkDrop warp pass. Their composite shaders
// can draw directly to the canvas without a feedback framebuffer.
(() => {
  const precision = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
  `;
  const vertexSource = precision + `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(0.5 + 0.5 * position.x, 0.5 - 0.5 * position.y);
      gl_Position = vec4(position, 0.0, 1.0);
    }`;

  const fragmentHeader = precision + `
    varying vec2 uv;
    uniform vec3 bands;
    uniform float phase, aspect;
    uniform vec4 camera;
    uniform sampler2D noiseLq;
    float saturate(float value) { return clamp(value, 0.0, 1.0); }
  `;
  const afterhoursTunnel = `
    void main() {
      vec2 p = (uv - 0.5) * 2.0;
      p.x *= aspect;
      p -= camera.xy;
      p = vec2(camera.z*p.x-camera.w*p.y, camera.w*p.x+camera.z*p.y);
      vec3 axes = abs(vec3(p.y, 0.8660254*p.x+0.5*p.y, 0.8660254*p.x-0.5*p.y));
      float radius = max(max(axes.x,axes.y),axes.z);
      float minorAxis = min(min(axes.x,axes.y),axes.z);
      float medianAxis = axes.x+axes.y+axes.z-radius-minorAxis;
      float radiusSafe = max(radius,0.008);
      float depth = -2.65*log2(radiusSafe);
      float along = fract(depth+phase+0.5)-0.5;
      float d = abs(along);
      float hair = 1.0-smoothstep(0.008,0.027,d);
      float halo = exp2(-18.0*d);
      float twin = exp2(-95.0*abs(abs(along-0.07)-0.008));
      float corner = (radius-medianAxis)/radiusSafe;
      float rail = exp2(-85.0*corner);
      float face = saturate(0.5+0.48*p.x/radiusSafe);
      float fog = smoothstep(0.009,0.23,radius);
      float floorLight = saturate(0.24+0.65*p.y/radiusSafe);
      float colorMix = saturate(0.12+0.64*face+0.18*floorLight+0.10*(bands.y-0.7));
      vec3 alloy = mix(vec3(1.0,0.063,0.27),vec3(1.0,0.40,0.072),colorMix);
      float panel = 0.5+0.5*cos(6.28318*(along+0.22));
      vec3 wall = vec3(0.024,0.011,0.037)+vec3(0.052,0.015,0.046)*panel*(0.3+0.7*face);
      vec3 gates = alloy*(0.50*hair+0.31*halo+0.12*twin)*(0.88+0.13*bands.x);
      gates += vec3(0.96,0.64,0.45)*hair*(0.075+0.17*rail+0.10*bands.z);
      vec3 seams = vec3(0.15,0.10,0.29)*rail*(0.40+0.60*panel);
      vec3 distanceGlow = vec3(0.42,0.115,0.085)*exp2(-7.5*radius);
      gl_FragColor = vec4(wall+distanceGlow+(gates+seams)*fog,1.0);
    }`;

  const liquidChrome = `
    void main() {
      vec2 p = (uv - 0.5)*2.0;
      p.x *= aspect;
      float b = saturate(bands.x*0.69);
      float m = saturate(bands.y*0.58);
      float h = saturate(bands.z*0.65);
      float a = dot(p,vec2(0.94,1.66))+phase;
      float d = dot(p,vec2(-1.12,1.04))-0.67*phase;
      float bend = 1.15+0.68*b;
      float u = 2.75*p.x-1.22*p.y+bend*sin(a)+0.60*sin(d)-0.64*phase;
      vec2 du = vec2(2.75,-1.22)+bend*cos(a)*vec2(0.94,1.66)+0.60*cos(d)*vec2(-1.12,1.04);
      float v = dot(p,vec2(-0.67,2.34))+1.32*sin(a*0.71-d*0.48)+phase*0.47;
      vec2 dv = vec2(-0.67,2.34)+1.32*cos(a*0.71-d*0.48)*vec2(1.205,0.679);
      vec2 slope = 0.52*cos(u)*du+(0.25+0.09*m)*cos(v)*dv;
      vec3 n = normalize(vec3(-slope,1.0));
      vec3 r = reflect(vec3(0.0,0.0,-1.0),n);
      float band = abs(r.y-0.22*r.x+0.10);
      float broad = saturate(1.0-2.3*band);
      float lip = saturate(1.0-17.0*abs(band-0.16));
      float shoulder = saturate(0.60*r.x+0.66*r.z+0.14);
      float copper = saturate(1.0-6.8*abs(r.x+0.33*r.z+0.41))*saturate(-1.8*r.y-0.18);
      float grain = texture2D(noiseLq,vec2(u*0.21,v*3.9)).r;
      float cavity = 0.74+0.26*sin(u);
      vec3 col = vec3(0.021,0.027,0.033)+vec3(0.22,0.26,0.29)*shoulder*shoulder;
      col += vec3(0.69,0.72,0.73)*broad*broad+vec3(0.31,0.32,0.31)*lip*lip;
      col += vec3(0.61,0.25,0.12)*copper*copper*(0.62+0.38*h);
      gl_FragColor = vec4(col*cavity*(0.945+0.09*grain),1.0);
    }`;

  const polarRibbons = `
    void main() {
      float x = 2.0*uv.x-1.0;
      float y = uv.y;
      float t = phase;
      float sweep = sin(3.35*x+t*0.72);
      float fold = sin(7.7*x-t*0.48+1.15*sweep);
      float lip = 0.53+0.15*x+(0.092+0.022*bands.x)*sweep+(0.047+0.013*bands.x)*fold;
      float h = lip-y;
      float tilt = x+0.31*h+0.10*h*h;
      float fibres = 0.5+0.5*sin(118.0*tilt+3.8*sin(16.0*tilt+t)+2.3*fold);
      float plaits = 0.5+0.5*sin(34.0*tilt+2.1*sin(6.7*tilt-t));
      float upper = max(h,0.0);
      float gate = smoothstep(-0.006,0.010,h);
      float depth = exp2(-upper*(13.0-3.0*plaits-1.6*bands.y));
      float body = gate*depth*(0.13+0.40*plaits+0.20*fibres*fibres);
      float edge = exp2(-abs(h)*(220.0-21.0*bands.x));
      float glint = exp2(-abs(h)*880.0)*(0.28+0.26*bands.z);
      float envelope = (0.58+0.42*smoothstep(-0.85,0.35,x))*(0.69+0.31*plaits);
      vec3 mint = mix(vec3(0.028,0.70,0.53),vec3(0.11,0.34,0.80),saturate(0.37-0.42*x+0.13*fold));
      vec3 front = envelope*((1.30*body+edge)*mint+glint*vec3(0.68,0.98,0.85));
      float curl = sin(3.95*x-t*0.53+1.9);
      float farLip = 0.43-0.13*x+0.122*curl+0.038*sin(8.15*x+t*0.42+1.2*curl);
      float k = farLip-y;
      float ribs = 0.5+0.5*sin(58.0*(x-0.38*k)+2.8*sin(9.2*x+t*0.6));
      float veil = smoothstep(-0.005,0.009,k)*exp2(-max(k,0.0)*(18.0-2.0*bands.y));
      float rim = exp2(-abs(k)*245.0);
      vec3 orchid = mix(vec3(0.60,0.12,0.80),vec3(0.25,0.18,0.85),saturate(0.52+0.48*x));
      vec3 rear = (0.86-0.30*x)*(orchid*(veil*(0.20+0.36*ribs*ribs)+0.70*rim)+vec3(0.56,0.33,0.61)*exp2(-abs(k)*880.0)*(0.25+0.16*bands.z));
      float dusk = exp2(-12.0*abs(y-0.55));
      vec3 sky = vec3(0.004,0.007,0.021)+dusk*vec3(0.014,0.020,0.046);
      gl_FragColor = vec4(sky+rear*(1.0-0.53*saturate(edge+body))+front,1.0);
    }`;

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('MilkDrop shader allocation failed');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(message || 'MilkDrop shader compilation failed');
    }
    return shader;
  }

  function buildProgram(gl, vertex, fragmentSource) {
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentHeader + fragmentSource);
    const program = gl.createProgram();
    try {
      if (!program) throw new Error('MilkDrop program allocation failed');
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.bindAttribLocation(program, 0, 'position');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'MilkDrop program link failed');
      }
      const uniform = name => gl.getUniformLocation(program, name);
      return { program, phase: uniform('phase'), bands: uniform('bands'), aspect: uniform('aspect'), camera: uniform('camera') };
    } catch (error) {
      if (program) gl.deleteProgram(program);
      throw error;
    } finally {
      gl.deleteShader(fragment);
    }
  }

  function create(canvas) {
    let gl;
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
    } catch { return null; }
    if (!gl) return null;

    const presets = [];
    let vertex, buffer, noise, disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      gl.useProgram(null);
      presets.forEach(({ program }) => gl.deleteProgram(program));
      if (buffer) gl.deleteBuffer(buffer);
      if (noise) gl.deleteTexture(noise);
    }
    try {
      vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
      for (const fragment of [afterhoursTunnel, liquidChrome, polarRibbons]) {
        presets.push(buildProgram(gl, vertex, fragment));
      }
      buffer = gl.createBuffer();
      noise = gl.createTexture();
      if (!buffer || !noise) throw new Error('MilkDrop GPU allocation failed');
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      // MilkDrop's repeatable, linearly filtered sampler_noise_lq uses 256² texels.
      const texels = new Uint8Array(256 * 256);
      let seed = 817;
      for (let i = 0; i < texels.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        texels[i] = seed >>> 24;
      }
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, texels);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    } catch (error) {
      if (!gl.isContextLost()) console.warn('MilkDrop:', error.message);
      dispose();
      return null;
    } finally {
      if (vertex) gl.deleteShader(vertex);
    }

    let current = -1, travel = 0, low = 0, mid = 0, high = 0;
    let viewportWidth = 0, viewportHeight = 0;
    function render(index, elapsed, delta, bands) {
      const preset = presets[index];
      if (disposed || !preset || gl.isContextLost()) return false;
      if (current !== index) {
        gl.useProgram(preset.program);
        current = index;
        travel = low = mid = high = 0;
      }
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      if (!width || !height) return false;
      if (width !== viewportWidth || height !== viewportHeight) {
        gl.viewport(0, 0, width, height);
        viewportWidth = width;
        viewportHeight = height;
      }
      gl.uniform1f(preset.aspect, width / height);
      const dt = Math.max(0, Math.min(index === 2 ? 1/15 : 0.07, delta));
      const bass = Math.max(0, Math.min(1.7, bands.bass));
      const middle = Math.max(0, Math.min(1.7, bands.mid));
      const treble = Math.max(0, Math.min(1.7, bands.treb));
      if (index === 1) {
        gl.uniform3f(preset.bands, bands.bass, bands.mid, bands.treb);
        gl.uniform1f(preset.phase, elapsed * 0.21);
      } else {
        const lowBlend = 1 - Math.exp(-(index === 0 ? 8 : 5) * dt);
        const midBlend = index === 0 ? lowBlend : 1 - Math.exp(-3 * dt);
        low += (bass - low) * lowBlend;
        mid += (middle - mid) * midBlend;
        high += (treble - high) * midBlend;
        gl.uniform3f(preset.bands, low, mid, high);
        if (index === 0) {
          travel = (travel + dt * (0.36 + 0.78 * low)) % 12;
          const sway = Math.sin(elapsed * 0.17), roll = 0.09 * sway;
          gl.uniform4f(preset.camera, 0.10*sway + 0.04*Math.sin(elapsed*0.31), 0.042*Math.cos(elapsed*0.23), Math.cos(roll), Math.sin(roll));
        } else {
          travel += dt * (0.15 + 0.12 * mid);
        }
        gl.uniform1f(preset.phase, travel);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }
    return { render, dispose };
  }

  window.InteonMilkDropRenderer = { create };
})();
