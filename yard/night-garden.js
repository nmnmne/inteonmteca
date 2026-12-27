import * as THREE from './vendor/three.module.js';

// A curved leaf with a folded midrib. Give the surface enough normals for
// grazing light to trace the wet edges, even at eye level by the bench.
function blade() {
  const pos=[],tri=[],tint=[];
  for(let i=0;i<6;i++) {
    const f=i/5,w=.025+.9*Math.sin(f*3.14)**.81;
    const h=.14*Math.sin(f*4.)-.07*f;
    for(const j of [-1,0,1]) {
      pos.push(2*f-1,h+(j ? -.18*w : 0),j*w);
      tint.push(...(j>0?[.65,.79,.64]:j<0?[.71,.89,.92]:[.97,1.,.82]));
    }
    if(i===5)continue;
    for(const j of [0,1]){
      const a=i*3+j;
      tri.push(a,a+1,a+3,a+1,a+4,a+3);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  return geo;
}

// A stand of dog roses on the verge. The sprays, flower heads and drops
// share positions so wind and parallax don't separate the highlights.
function roses(scene,coarse,random,drop) {
  const leaves=[],flowers=[],branches=[];
  const pose=new THREE.Object3D();
  const stems=[
    [-2.4,11.38,.79],[-3.13,11.61,.94],[-3.68,11.91,.73],
    [1.32,9.42,.98],[1.86,9.06,1.14],[2.46,8.71,.89],[2.83,8.12,.84],
    [7.78,10.94,1.22],[8.49,11.74,.83],[9.1,12.76,.64],
    [2.41,21.73,.69],[3.28,21.93,.74],[1.72,21.51,.85],
    [9.47,23.85,.85],[10.41,25.15,.88],[-6.58,13.47,.66],
  ];
  const up=new THREE.Vector3(0,1,0);
  for(const [x,z,height] of stems) {
    for(let i=0;i<32;i++) {
      const angle=i*2.4;
      const r=height*Math.sqrt(random())*.68;
      const tip=new THREE.Vector3(x+Math.sin(angle)*r,height*(.76+random()*.43)-r*r*.85,z+Math.cos(angle)*r);
      const base=new THREE.Vector3(x+.2*(random()-.5),.05,z+.2*(random()-.5));
      const delta=tip.clone().sub(base);
      pose.position.lerpVectors(base,tip,.5);
      pose.scale.set(.008,delta.length(),.008);
      pose.quaternion.setFromUnitVectors(up,delta.normalize());
      pose.updateMatrix();
      branches.push([pose.matrix.clone(),new THREE.Color(0x404c39)]);
      const n=coarse ? 11 : 17;
      for(let j=0;j<n;j++) {
        const t=.24+.76*j/n;
        const a=angle+j*2.4;
        pose.position.lerpVectors(base,tip,t);
        pose.position.x+=Math.cos(a)*.075;
        pose.position.z+=Math.sin(a)*.075;
        pose.rotation.set(random()*.67,a,.25+random()*.75);
        pose.scale.set(.098+random()*.047,.104,.035+random()*.022);
        pose.updateMatrix();
        leaves.push([pose.matrix.clone(),new THREE.Color(.028,.148,.073).multiplyScalar((.35+random())*t)]);
        if(t>.75 && random()<.48)drop(pose.position.x,pose.position.y+.04,pose.position.z,.44+random()*.68,0);
      }
      if(random()>.47) continue;
      const tint=new THREE.Color([0xffdbcd,0xff3846,0xff6863,0xfff3e5][Math.floor(random()*4)]);
      for(let j=0;j<6;j++){
        const a=j*1.257+angle;
        pose.position.copy(tip);
        if(j<5) {
          pose.position.x+=.035*Math.sin(a);
          pose.position.z+=.035*Math.cos(a);
          pose.rotation.set(-.6,a,.24);
          pose.scale.set(.039,.017,.05);
        } else {
          pose.position.y+=.018;
          pose.rotation.set(0,0,0);
          pose.scale.set(.023,.018,.023);
        }
        pose.updateMatrix();
        flowers.push([pose.matrix.clone(),j===5 ? new THREE.Color(0xffbe5d) : tint]);
      }
      drop(tip.x,tip.y+.03,tip.z,1.4,1);
    }
  }
  function batch(name,parts,shape,material) {
    const mesh=new THREE.InstancedMesh(shape,material,parts.length);
    parts.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color)});
    mesh.name=name;
    scene.add(mesh);
  }
  batch('rose-stems',branches,new THREE.CylinderGeometry(1,1,1,4,1,true),new THREE.MeshLambertMaterial());
  batch('rose-foliage',leaves,blade(),new THREE.MeshPhongMaterial({side:THREE.DoubleSide,vertexColors:true,specular:0x85b8b2,shininess:44}));
  batch('rose-flower',flowers,new THREE.IcosahedronGeometry(),new THREE.MeshLambertMaterial({emissive:0x862728}));
}

export function eveningGarden({scene},coarse) {
  let seed=341661;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const pos=[],fields=[];
  function drop(x,y,z,brightness,type) {
    pos.push(x,y,z);
    fields.push(brightness,type,random());
  }
  roses(scene,coarse,random,drop);
  const local=new THREE.Vector3(),basis=new THREE.Matrix4();
  scene.traverse(item=>{
    if(!item.name.startsWith('street-crowns-'))return;
    for(let i=0;i<item.count;i++){
      item.getMatrixAt(i,basis);
      const count=coarse ? 4 : 7;
      for(let j=0;j<count;j++){
        local.set(random()*.62-.31,.13+random()*.34,(random()-.5)*.11).applyMatrix4(basis);
        const intensity=.18+1.6*Math.pow(random(),2);
        drop(local.x,local.y,local.z,intensity,random()<.11 ? 1:0);
      }
    }
  });
  // Sparse threads of points descend from the rim of the main building.
  // Leave the bottom storeys and the view through the windows clear.
  for(let i=0;i<260;i++){
    const length=random()**2*9.6+1.17;
    const dist=random()*47.2;
    const x=-4.32-dist*.869+1.01;
    const z=5.72+dist*.495+1.66;
    for(let j=0;j<length;j+=.31){
      if(random()<.18)continue;
      drop(x,25.14-j,z,(1.-j/length)*(.43+.83*random()),2);
    }
  }
  // Light caught in the last drops falling near the lanterns.
  for(const point of scene.userData.streetLamps){
    for(let i=0;i<(coarse?95:180);i++){
      const radius=.5+random()*3.36, a=random()*Math.PI*2;
      drop(point.x+Math.sin(a)*radius,point.y-random()*6,point.z+Math.cos(a)*radius,random()*.73,3);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('field',new THREE.Float32BufferAttribute(fields,3));
  const uniforms={time:{value:0},beat:{value:0},pixels:{value:1}};
  const mat=new THREE.ShaderMaterial({
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec3 field;
      uniform float time,beat,pixels;
      varying vec3 shine;
      void main(){
        float kind=field.y,seed=field.z;
        vec3 p=position;
        if(kind>2.5) {
          p.y=1.2+mod(p.y-time*(.73+.37*seed),6.);
          p.x+=.18*sin(seed*16.+time);
        }
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float dist=length(mv.xyz);
        float glint=.5+.5*cos(time*(.76+seed)+seed*62.+mv.x*.82);
        float level=.36+1.41*glint*glint;
        if(kind==2.)level=.33+.35*glint+.54*beat;
        vec3 tint=kind==1.?vec3(1.,.51,.28):vec3(.22,.97,1.);
        if(kind==2.)tint=vec3(.027,.6,1.);
        if(kind>2.5)tint=vec3(1.,.54,.18);
        float rad=kind<1.5 ? 2.1+field.x*2.58 : 2.8;
        gl_PointSize=clamp(rad*pixels*17./max(dist,7.),1.2,6.8);
        shine=tint*level*field.x*(1.-smoothstep(24.,69.,dist))*smoothstep(1.,4.,dist);
      }`,
    fragmentShader:`
      varying vec3 shine;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        gl_FragColor=vec4(shine*(exp(-6.8*d)+.105*max(0.,1.-d)),1.);
      }`
  });
  const drops=new THREE.Points(geo,mat);
  drops.name='dew-on-leaves';
  drops.onBeforeRender=renderer=>{
    uniforms.pixels.value=(renderer.getRenderTarget()?.height || renderer.domElement.height)/830;
  };
  scene.add(drops);
  return {
    update(t,beat){uniforms.time.value=t;uniforms.beat.value=beat},
    dispose(){drops.removeFromParent();mat.dispose();geo.dispose()}
  };
}
