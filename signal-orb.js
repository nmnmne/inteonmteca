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
    uniform float t, size, pulse, pressure;
    uniform vec2 contactPoint;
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
      vec2 plane=p.xy*(1.+p.z*.07);
      // A radius of sqrt(.1) covers a tenth of the projected disc. Only
      // the front skin dents. Outside that patch positions and colour stay exact.
      vec2 d=plane-contactPoint;
      float r=length(d)/.31623;
      float front=smoothstep(-.25,.25,p.z);
      float press=pressure*front*(1.-smoothstep(.05,1.,r));
      if(dust) press*=.32;
      plane+=press*(.74*d-.082*contactPoint);
      float lip=smoothstep(.22,.62,r);
      glow=shade*brightness*(1.+press*(1.12*lip-.32));
      gl_Position=vec4(plane*.573,0.,1.);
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
  const contactPoint=gl.getUniformLocation(program,'contactPoint');
  const pressure=gl.getUniformLocation(program,'pressure');
  const ball=canvas.parentElement;
  let pointer=null, depth=0, velocity=0;

  function deform(seconds) {
    const target=pointer===null ? 0 : 1;
    if(reduce.matches){
      depth=target;
      velocity=0;
    }else{
      const steps=Math.max(1,Math.ceil(seconds*120)), dt=seconds/steps;
      for(let i=0;i<steps;i++){
        velocity+=((target-depth)*610-velocity*(target ? 42 : 24))*dt;
        depth+=velocity*dt;
      }
      if(Math.abs(depth-target)<.001 && Math.abs(velocity)<.01){
        depth=target;
        velocity=0;
      }
    }
    gl.uniform1f(pressure,Math.min(1,depth));
  }
  function touch(event){
    const box=canvas.getBoundingClientRect();
    const radius=box.width*.573/2;
    if(!radius)return;
    const x=(event.clientX-box.left-box.width/2)/radius;
    const y=(box.top+box.height/2-event.clientY)/radius;
    gl.uniform2f(contactPoint,x,y);
    if(reduce.matches)refresh();
  }
  ball.classList.add('interactive');
  ball.addEventListener('pointerdown',event=>{
    if(pointer!==null || event.button!==0) return;
    event.preventDefault();
    pointer=event.pointerId;
    ball.setPointerCapture(pointer);
    velocity=10;
    touch(event);
  });
  ball.addEventListener('pointermove',event=>{
    if(pointer===event.pointerId)touch(event);
  });
  function release(event){
    if(pointer===null || (event?.pointerId!=null && event.pointerId!==pointer))return;
    const id=pointer;
    pointer=null;
    if(ball.hasPointerCapture(id))ball.releasePointerCapture(id);
    if(reduce.matches)refresh();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])ball.addEventListener(name,release);
  window.addEventListener('blur',release);
  let last = -Infinity, handle, seen, phase = 0;
  function paint(now) {
    if (!reduce.matches) handle=requestAnimationFrame(paint);
    const active=pointer!==null || depth || velocity;
    if (!active && now-last < 39) return;
    const dt=Number.isFinite(last) ? Math.min(.08,(now-last)/1000) : 0;
    if (!reduce.matches)phase+=dt;
    last=now;
    const px=Math.min(1350,Math.round(canvas.clientHeight*Math.max(1.6,devicePixelRatio)));
    if (!px) return;
    deform(dt);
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
  function reset(){
    release();
    depth=velocity=0;
    gl.uniform1f(pressure,0);
    refresh();
  }
  const resize=new ResizeObserver(reset);
  resize.observe(canvas);
  const observer = new MutationObserver(refresh);
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',reset);
  reduce.addEventListener('change',reset);
})();
