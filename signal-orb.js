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
    uniform vec2 grip, pull;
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
      // Pin the nearest skin to the fingertips. The rear surface and loose
      // sparks lag behind, keeping the ball round on the unheld side.
      vec2 d=plane-grip;
      float contact=exp(-2.7*dot(d,d))*(.08+.92*smoothstep(-.7,.32,p.z));
      float strain=length(pull);
      float weight=contact*(dust ? .4+.5*r2 : 1.);
      plane+=weight*(pull-.54*pressure*d);
      // Soft compression at rest gives way to a long axis as we pull.
      plane+=.12*pressure*(1.-strain)*vec2(plane.x,-plane.y);
      plane+=.72*pull*dot(plane,pull)-.32*strain*strain*plane;
      glow=shade*brightness*(1.+weight*(.30*pressure+.32*strain));
      gl_Position=vec4(plane*(.573/1.5),0.,1.);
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
  const grip=gl.getUniformLocation(program,'grip');
  const pull=gl.getUniformLocation(program,'pull');
  const pressure=gl.getUniformLocation(program,'pressure');
  const ball=canvas.parentElement;
  const field=ball.parentElement;
  const spring=()=>({pos:0,velocity:0});
  const x=spring(), y=spring(), sx=spring(), sy=spring(), squeeze=spring();
  let drag=null;
  const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
  function step(axis,target,k,damping,dt) {
    if(reduce.matches) {
      axis.pos=target;
      axis.velocity=0;
      return;
    }
    axis.velocity+=((target-axis.pos)*k-damping*axis.velocity)*dt;
    axis.pos+=axis.velocity*dt;
    if(Math.abs(target-axis.pos)<.001 && Math.abs(axis.velocity)<.01) {
      axis.pos=target;
      axis.velocity=0;
    }
  }
  function deform(seconds) {
    // Integrate in short steps so a slow frame can't launch the ball.
    const steps=Math.max(1,Math.ceil(seconds*120)), dt=seconds/steps;
    const dx=drag?.x || 0, dy=drag?.y || 0;
    const radius=drag?.radius || 1;
    const travel=1-.89*radius/(radius+Math.hypot(dx,dy));
    for(let i=0;i<steps;i++){
      const k=drag ? 1100 : 151, damping=drag ? 53 : 11;
      step(x,dx*travel,k,damping,dt);
      step(y,dy*travel,k,damping,dt);
      const px=drag ? dx-x.pos : 0, py=drag ? dy-y.pos : 0;
      const norm=Math.max(radius,Math.hypot(px,py)/.92);
      step(sx,px/norm,790,drag ? 42 : 13,dt);
      step(sy,-py/norm,790,drag ? 42 : 13,dt);
      step(squeeze,drag ? 1 : 0,490,drag ? 29 : 14,dt);
    }
    ball.style.transform=x.pos || y.pos ? 'translate('+x.pos+'px,'+y.pos+'px)' : '';
    gl.uniform2f(pull,sx.pos,sy.pos);
    gl.uniform1f(pressure,squeeze.pos);
  }
  ball.classList.add('interactive');
  ball.addEventListener('pointerdown',event=>{
    if(drag || event.button!==0) return;
    const box=ball.getBoundingClientRect(), area=field.getBoundingClientRect();
    const radius=box.height*.441;
    if(!radius)return;
    event.preventDefault();
    ball.setPointerCapture(event.pointerId);
    ball.classList.add('dragging');
    drag={id:event.pointerId, radius, x:x.pos, y:y.pos,
      x0:event.clientX-x.pos, y0:event.clientY-y.pos,
      maxX:Math.max(0,(area.width-box.width)/2), maxY:Math.max(0,(area.height-box.height)/2)};
    gl.uniform2f(grip,(event.clientX-box.left-box.width/2)/radius,
      (box.top+box.height/2-event.clientY)/radius);
    squeeze.velocity=9;
    if(reduce.matches)refresh();
  });
  ball.addEventListener('pointermove',event=>{
    if(event.pointerId!==drag?.id)return;
    drag.x=clamp(event.clientX-drag.x0,drag.maxX);
    drag.y=clamp(event.clientY-drag.y0,drag.maxY);
    if(reduce.matches)refresh();
  });
  function release(event){
    if(!drag || (event?.pointerId!=null && event.pointerId!==drag.id))return;
    const id=drag.id;
    drag=null;
    ball.classList.remove('dragging');
    if(ball.hasPointerCapture(id))ball.releasePointerCapture(id);
    if(reduce.matches)refresh();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])ball.addEventListener(name,release);
  window.addEventListener('blur',release);
  let last = -Infinity, handle, seen, phase = 0;
  function paint(now) {
    if (!reduce.matches) handle=requestAnimationFrame(paint);
    const active=drag || x.pos || y.pos || squeeze.pos || squeeze.velocity;
    if (!active && now-last < 39) return;
    const dt=Number.isFinite(last) ? Math.min(.08,(now-last)/1000) : 0;
    if (!reduce.matches)phase+=dt;
    last=now;
    const px=Math.min(1350,Math.round(canvas.clientHeight*Math.max(1.6,devicePixelRatio)));
    if (!px) return;
    if(active || sx.pos || sy.pos)deform(dt);
    if (canvas.width!==px) {
      canvas.width=canvas.height=px;
      gl.viewport(0,0,px,px);
      gl.uniform1f(pointSize,px/(390*1.5));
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
    for(const axis of [x,y,sx,sy,squeeze])axis.pos=axis.velocity=0;
    ball.style.transform='';
    gl.uniform2f(pull,0,0);
    gl.uniform1f(pressure,0);
    refresh();
  }
  const resize=new ResizeObserver(reset);
  resize.observe(canvas);
  resize.observe(field);
  const observer = new MutationObserver(refresh);
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',reset);
  reduce.addEventListener('change',reset);
})();
