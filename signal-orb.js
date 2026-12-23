(() => {
  "use strict";
  const canvas = document.getElementById('orb');
  const gl = canvas.getContext('webgl2', {alpha:true, antialias:false, depth:false, premultipliedAlpha:true});
  if (!gl) {
    canvas.className = 'still';
    return;
  }
  const program = gl.createProgram();
  function attach(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  // Sample an animated surface in spirals. Sparse off-surface points form the corona.
  attach(gl.VERTEX_SHADER, `
    uniform float t, size, pulse;
    out vec3 glow;
    float hash(float n) { return fract(sin(n)*43758.5453); }
    mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    void main() {
      float id=float(gl_VertexID);
      float r1=hash(id*1.721), r2=hash(id*.47), r3=hash(id*5.323);
      bool dust=id>=64000.;
      float row=floor(id/400.);
      float phi=dust ? 6.283*r1 : (mod(id,400.)+row*.68)*.015708;
      float y=dust ? 2.*r2-1. : (row+.5)/80.-1.;
      float rad=sqrt(max(0.,1.-y*y));
      vec3 p=vec3(cos(phi)*rad,y,sin(phi)*rad);
      float u=t*.32;
      float bend=sin(4.4*p.x+2.6*p.z+u)*.23 + cos(3.*p.z-u)*.1;
      float ripple=sin(p.x*3.1+1.6*p.y+u)*cos(p.y*4.3+1.6*p.z-u)+.36*cos(6.7*p.z+3.*p.x-u);
      float offset=dust ? pow(r3,3.)*.52 : .013*(r3-.5);
      p*=1.+.117*ripple+offset+.024*pulse*sin(phi*6.+t*2.);
      p.y+=bend*rad;
      p.xz*=turn(.4*sin(p.y*3.+u*.6)+u*.28);
      p.yz*=turn(.36*sin(.42*u)+.36);
      p.xy*=turn(.4+.08*sin(.66*u));
      float brightness=dust ? .09+.6*pow(hash(id*7.9),4.) : .105+.20*r1+.17*pow(sin(row*6.37+u),6.);
      float lit=smoothstep(-.8,1.,p.z-.32*p.x+.25*p.y);
      brightness*=.18+.91*lit;
      vec3 shade=mix(vec3(1.,.065,.017),vec3(1.,.455,.20),lit*lit);
      brightness*=1.33+.36*smoothstep(.15,.55,ripple);
      glow=shade*brightness;
      gl_Position=vec4(p.xy*.573*(1.+p.z*.07),0.,1.);
      gl_PointSize=size*(dust ? .85+1.5*r1 : 1.08+.96*r2);
    }`);
  attach(gl.FRAGMENT_SHADER, `
    in vec3 glow;
    out vec4 color;
    void main() {
      vec2 uv=2.*gl_PointCoord-1.;
      float falloff=max(0.,1.-dot(uv,uv));
      color=vec4(glow*falloff,glow.r*falloff);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    canvas.className='still';
    return;
  }
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE);
  const time = gl.getUniformLocation(program, 't');
  const pointSize = gl.getUniformLocation(program, 'size');
  const pulse = gl.getUniformLocation(program, 'pulse');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -Infinity, handle, seen, phase = 0;
  function paint(now) {
    if (!reduce.matches) handle=requestAnimationFrame(paint);
    if (now-last < 39) return;
    if (Number.isFinite(last)) phase+=Math.min(.08,(now-last)/1000);
    last=now;
    const px=Math.min(900,Math.round(canvas.clientHeight*Math.max(1.6,devicePixelRatio)));
    if (!px) return;
    if (canvas.width!==px) {
      canvas.width=canvas.height=px;
      gl.viewport(0,0,px,px);
      gl.uniform1f(pointSize,px/390);
    }
    const audio = document.getElementById('audio');
    let level=0;
    if(!audio.paused && !reduce.matches) {
      const bass=window.DJ_ANALYSIS?.[audio.getAttribute('src')]?.bass;
      if (bass) level=bass[Math.floor(audio.currentTime/audio.duration*bass.length)]||0;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(time,phase);
    gl.uniform1f(pulse,level);
    gl.drawArrays(gl.POINTS,0,70500);
  }
  function refresh() {
    cancelAnimationFrame(handle);
    last=-Infinity;
    if (seen && !document.hidden && !document.querySelector('dialog:modal')) paint(performance.now());
  }
  new IntersectionObserver(([entry])=>{seen=entry.isIntersecting;refresh()}).observe(canvas);
  new ResizeObserver(refresh).observe(canvas);
  const observer = new MutationObserver(refresh);
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',refresh);
  reduce.addEventListener('change',refresh);
})();
