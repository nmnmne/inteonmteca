import * as THREE from './vendor/three.module.js';

// Project a triangular lattice on each of the four upper octahedron faces.
// The sine spacing keeps the base joints on a regular arc. Each strut is
// shaded on both adjacent faces, but each joint gets just one bright point.
function lattice(n, rotation) {
  const faces=[], coordinates=[], nodes=[], phases=[], foot=[], rim=[];
  const arc=i=>Math.sin(i*Math.PI/(2*n));
  function triangle(a,b,c) {
    faces.push(...a,...b,...c);
    coordinates.push(1,0,0, 0,1,0, 0,0,1);
  }
  const rows=[];
  for(let i=0;i<=n;i++) {
    const row=[];
    for(let k=0;k<4;k++) {
      const phi=rotation+k*Math.PI/2, c=Math.cos(phi), s=Math.sin(phi);
      for(let j=0;j<i;j++) {
        const x=arc(i-j), z=arc(j), y=arc(n-i);
        const r=Math.hypot(x,y,z);
        row.push([(c*x-s*z)/r,y/r,(s*x+c*z)/r]);
      }
    }
    if(!i) row.push([0,1,0]);
    rows.push(row);
    for(const p of row) {
      nodes.push(...p);
      phases.push((nodes.length*.61803398875)%1);
    }
    if(!i) continue;
    const above=rows[i-1];
    for(let k=0;k<4;k++) {
      for(let j=0;j<i;j++) {
        const a=k*i+j, b=k*(i-1)+j;
        const right=row[(a+1)%row.length], peak=above[b%above.length];
        triangle(row[a],peak,right);
        if(j<i-1) triangle(peak,above[(b+1)%above.length],right);
      }
    }
  }
  // A low vertical strip remains visible at eye level, even from the ground.
  const ring=rows[n];
  for(let i=0;i<=ring.length;i++) {
    const [x,,z]=ring[i%ring.length];
    foot.push(x,.0006,z,x,.034,z);
    rim.push(i/ring.length,0,i/ring.length,1);
  }
  const geometry=(points,key,data,size)=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
    return g;
  };
  const base=geometry(foot,'uv',rim,2), indices=[];
  for(let i=0;i<ring.length*2;i+=2) indices.push(i,i+1,i+2,i+1,i+3,i+2);
  base.setIndex(indices);
  return {
    panels:geometry(faces,'bary',coordinates,3),
    knots:geometry(nodes,'phase',phases,1),
    base
  };
}

// All layers use the same travelling wave, so a lit joint hands its colour
// to the spokes meeting it. The two shells travel in opposite directions.
const optical=`
  uniform float seconds, energy, intensity, density;
  varying vec3 local, eye;
  void projectPoint() {
    local=position;
    vec3 scale=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
    eye=(cameraPosition-modelMatrix[3].xyz)/scale;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const colour=`
  uniform float seconds, energy, intensity, density;
  varying vec3 local, eye;
  vec3 lightAt(vec3 p, out float pulse, out float rim) {
    vec3 normal=normalize(p);
    vec3 delta=eye-p;
    float view=dot(normal,delta)/max(.0001,length(delta));
    rim=1.-smoothstep(.0,.56,abs(view));
    // Outside, let the near arc draw the outline without superimposing the
    // entire far lattice. Inside, keep a continuous canopy overhead.
    float nearSide=1.-.91*smoothstep(1.,1.15,length(eye))*(1.-smoothstep(-.28,.04,view));
    #ifdef VIOLET
      float t=-seconds*.30+1.6;
      vec3 cold=vec3(.31,.14,.95), pearl=vec3(.86,.25,.72), hot=vec3(1.,.51,.27);
    #else
      float t=seconds*.37;
      vec3 cold=vec3(.012,.43,.98), pearl=vec3(.05,.96,.85), hot=vec3(.65,.94,1.);
    #endif
    float wave=dot(normal,vec3(cos(t),.72,sin(t)));
    float crest=sin(7.*wave-1.6*t+2.*normal.y);
    pulse=smoothstep(.86,1.,crest);
    float hue=.5+.5*sin(3.*wave+2.*normal.z-t);
    vec3 tint=mix(mix(cold,pearl,hue),hot,pulse*.84);
    return tint*intensity*nearSide*(1.+energy*(.1+.36*pulse));
  }
`;

function shell(scene, coarse, violet, seconds, energy) {
  const grid=lattice(violet ? 8 : 11,violet ? -.31 : .16);
  const intensity={value:0}, density={value:1};
  const settings={
    uniforms:{seconds,energy,intensity,density},
    defines:violet ? {VIOLET:1} : {},
    transparent:true, depthWrite:false, toneMapped:false,
    blending:THREE.AdditiveBlending, side:THREE.DoubleSide, forceSinglePass:true
  };
  const panels=new THREE.Mesh(grid.panels,new THREE.ShaderMaterial({
    ...settings,
    vertexShader:optical+`
      attribute vec3 bary;
      varying vec3 cell;
      varying float facet;
      void main(){
        projectPoint();
        cell=bary;
        facet=fract(floor(float(gl_VertexID)/3.)*.75487766);
      }`,
    fragmentShader:colour+`
      varying vec3 cell;
      varying float facet;
      void main() {
        vec3 dx=dFdx(cell),dy=dFdy(cell);
        vec3 distancePx=cell*inversesqrt(max(dx*dx+dy*dy,vec3(1e-12)));
        float d=min(distancePx.x,min(distancePx.y,distancePx.z))/density;
        float pulse,rim;
        vec3 tint=lightAt(local,pulse,rim);
        float thread=exp2(-4.4*d*d)+.075*exp2(-.24*d*d);
        float light=thread*(.22+.25*rim+.58*pulse);
        float glaze=(.002+.025*rim*rim)*(.26+.74*facet)*(.66+1.4*pulse);
        gl_FragColor=vec4(tint*(light+glaze),1.);
        #include <colorspace_fragment>
      }`
  }));
  const joints=new THREE.Points(grid.knots,new THREE.ShaderMaterial({
    ...settings,
    vertexShader:optical+`
      attribute float phase;
      varying float spark;
      void main(){
        projectPoint();
        spark=.38+.46*phase+.86*smoothstep(.89,1.,cos(seconds*.81+phase*91.));
        gl_PointSize=(4.8+3.1*spark)*density;
      }`,
    fragmentShader:colour+`
      varying float spark;
      void main(){
        float pulse,rim;
        vec3 tint=lightAt(local,pulse,rim);
        vec2 uv=gl_PointCoord*2.-1.;
        float r2=dot(uv,uv);
        float lens=exp2(-25.*r2)+.13*exp2(-4.8*r2);
        gl_FragColor=vec4(tint*lens*spark*(1.22+2.3*pulse+.65*rim),1.);
        #include <colorspace_fragment>
      }`
  }));
  const foot=new THREE.Mesh(grid.base,new THREE.ShaderMaterial({
    ...settings,
    vertexShader:optical+`
      varying vec2 band;
      void main(){projectPoint(); band=uv;}`,
    fragmentShader:colour+`
      varying vec2 band;
      void main(){
        float pulse,rim;
        vec3 tint=lightAt(local,pulse,rim);
        float width=clamp(fwidth(band.y)*density,.012,.48);
        float filament=1.-smoothstep(0.,width,abs(band.y-.12));
        float gate=1.-smoothstep(.21,.36,abs(fract(band.x*88.)-.5));
        float marks=gate*(1.-smoothstep(0.,width,abs(band.y-.64)));
        float shine=filament+.32*marks+.18*exp(-5.*band.y);
        gl_FragColor=vec4(tint*shine*(.82+1.55*pulse),1.);
        #include <colorspace_fragment>
      }`
  }));
  panels.name=violet ? 'digital-dome-2' : 'digital-dome-1';
  panels.position.set(39,0,-2.5);
  panels.scale.set(220,125,240).multiplyScalar(violet ? 1.65 : 1);
  panels.add(joints,foot);
  panels.visible=false;
  const parts=[panels,joints,foot];
  for(const part of parts) {
    part.userData.bakedShadowCaster=part.userData.bakedShadowReceiver=false;
    part.userData.digitalProxy=true;
    part.onBeforeRender=renderer=>{
      const h=renderer.getRenderTarget()?.height || renderer.domElement.height;
      density.value=THREE.MathUtils.clamp(h/(coarse ? 760 : 900),.85,1.9);
    };
  }
  scene.add(panels);
  return {
    reveal(amount){
      intensity.value=THREE.MathUtils.clamp(amount,0,1);
      panels.visible=intensity.value>.001;
    },
    dispose(){
      panels.removeFromParent();
      for(const part of parts) { part.geometry.dispose(); part.material.dispose(); }
    }
  };
}

export function createNightDomes(scene,coarse) {
  const seconds={value:0}, energy={value:0};
  const ice=shell(scene,coarse,false,seconds,energy);
  const violet=shell(scene,coarse,true,seconds,energy);
  return {
    update(time,inner,outer,level=0) {
      seconds.value=time;
      energy.value=THREE.MathUtils.clamp(level,0,1);
      ice.reveal(inner);
      violet.reveal(outer);
    },
    dispose(){ ice.dispose(); violet.dispose(); }
  };
}
