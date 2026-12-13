import * as THREE from './vendor/three.module.js';

const clamp = THREE.MathUtils.clamp;
const turnAngle = (from, to) => Math.atan2(Math.sin(to-from), Math.cos(to-from));
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const heading = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);

// Split surveyed drives at junctions. Several surveyed approaches end beside
// the centre of a longer street segment instead of sharing its survey vertex.
function makeStreets(layout) {
  const nodes = [], segments = [];
  function nodeAt(x,z) {
    let node = nodes.find(n => Math.hypot(n.x-x,n.z-z) < 1.55);
    if (!node) { node = {x,z,links:[]}; nodes.push(node); }
    return node;
  }
  for (const road of layout.roads || []) {
    if (road.render === false || road.kind !== 'asphalt' || road.widthM < 3.5) continue;
    const points = road.centerline.map(([x,z]) => nodeAt(x,z));
    for (let i=1;i<points.length;i++) if (points[i] !== points[i-1]) segments.push([points[i-1],points[i]]);
  }
  for (const [a,b] of segments) {
    const dx=b.x-a.x, dz=b.z-a.z, length2=dx*dx+dz*dz;
    const along=[];
    for (const n of nodes) {
      const t=((n.x-a.x)*dx+(n.z-a.z)*dz)/length2;
      if (t >= 0 && t <= 1 && Math.hypot(n.x-a.x-t*dx,n.z-a.z-t*dz)<1.9) along.push({t,n});
    }
    along.sort((p,q)=>p.t-q.t);
    for(let i=1;i<along.length;i++) {
      const p=along[i-1].n,q=along[i].n;
      if (!p.links.includes(q)) {p.links.push(q); q.links.push(p);}
    }
  }
  // Parked cars use cul-de-sacs. Moving drivers select circulating routes.
  const ends = nodes.filter(n=>n.links.length===1);
  while(ends.length) {
    const end=ends.pop(), near=end.links.pop();
    if (!near) continue;
    near.links=near.links.filter(n=>n!==end);
    if (near.links.length===1) ends.push(near);
  }
  return nodes.filter(n=>n.links.length>1);
}

// Bake coloured panels, fasteners, wheel spokes and lamps into a handful of
// indexed surfaces. Wheel matrices and the driver's head move independently.
function paintedParts() {
  const positions=[], normals=[], colors=[], indices=[];
  const tint=new THREE.Color(), matrix=new THREE.Matrix4(), rotation=new THREE.Quaternion();
  const point=new THREE.Vector3(), normal=new THREE.Vector3(), normalMatrix=new THREE.Matrix3();
  function add(geometry, color, x=0,y=0,z=0, rx=0,ry=0,rz=0) {
    rotation.setFromEuler(new THREE.Euler(rx,ry,rz));
    matrix.makeRotationFromQuaternion(rotation).setPosition(x,y,z);
    tint.set(color);
    const first=positions.length/3, p=geometry.attributes.position, n=geometry.attributes.normal;
    normalMatrix.getNormalMatrix(matrix);
    for(let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(matrix);
      normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix);
      positions.push(point.x,point.y,point.z); normals.push(normal.x,normal.y,normal.z);
      colors.push(tint.r,tint.g,tint.b);
    }
    if(geometry.index) for(const index of geometry.index.array) indices.push(first+index);
    else for(let i=0;i<p.count;i++) indices.push(first+i);
    geometry.dispose();
  }
  function box(color,x,y,z,w,h,l,rx=0,ry=0,rz=0) {
    add(new THREE.BoxGeometry(w,h,l), color,x,y,z,rx,ry,rz);
  }
  function panel(color,a,b,c,d) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...d],3));
    g.setIndex([0,1,2,0,2,3]); g.computeVertexNormals(); add(g,color);
  }
  function geometry() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); g.setIndex(indices);g.computeBoundingSphere();
    return g;
  }
  return {add,box,panel,geometry};
}

function wheelGeometry(bmw,distant=false) {
  const p=paintedParts(), rim=bmw ? 0xb9c2c6 : 0xb19777;
  if(distant) {
    p.add(new THREE.CylinderGeometry(.315,.315,.215,10),0x232326,0,0,0,0,0,Math.PI/2);
    p.add(new THREE.CylinderGeometry(.205,.205,.226,10),0x666a6c,0,0,0,0,0,Math.PI/2);
    for (const side of [-1,1]) for (let i=0;i<3;i++) {
      p.box(rim,side*.117,0,0,.013,.32,.034,i*Math.PI/3);
    }
    return p.geometry();
  }
  for(const [color,radius,width] of [[0x232326,.315,.215],[0x555962,.239,.221],[0x22262b,.215,.225],[0x8e9292,.16,.227]]) {
    p.add(new THREE.CylinderGeometry(radius,radius,width,20),color,0,0,0,0,0,Math.PI/2);
  }
  const count=bmw?10:6;
  for(const side of [-1,1]) {
    for(let i=0;i<count;i++) {
      const a=i*Math.PI*2/count;
      p.box(rim,side*.117,.126*Math.cos(a),.126*Math.sin(a),.019,.174,bmw?.028:.049,a);
    }
    p.add(new THREE.CylinderGeometry(.064,.064,.021,10),rim,side*.125,0,0,0,0,Math.PI/2);
  }
  return p.geometry();
}

function addPlate(p,z,front,bmw) {
  const face=z+front*.011;
  p.box(0xd6d9d2,0,.444,z,.455,.101,.017);
  p.box(0x608eae,-.191,.451,face,.038,.025,.004);
  const digits=bmw?['abgcd','abged','abcdef']:['abcdef','abcdfg','abged'];
  const strokes={a:[0,.030,.037,.006],g:[0,0,.037,.006],d:[0,-.030,.037,.006],
    f:[-.017,.015,.006,.029],b:[.017,.015,.006,.029],e:[-.017,-.015,.006,.029],c:[.017,-.015,.006,.029]};
  digits.forEach((segments,i)=>{
    for (const key of segments) {
      const [x,y,w,h]=strokes[key];p.box(0x283237,front*(x+i*.055-.091),.444+y,face,w,h,.004);
    }
  });
  p.box(0x566064,front*.115,.444,face,.005,.076,.004);
  p.box(0x52636c,front*.154,.444,face,.014,.052,.004);
}

function contactShadow(width,length) {
  const positions=[0,.012,0],colors=[0,0,0,.38],indices=[];
  for(let ring=0;ring<2;ring++) for(let i=0;i<24;i++) {
    const theta=i*2*Math.PI/24, radius=ring?1:.72;
    positions.push(width*radius*Math.cos(theta),.012,length*radius*Math.sin(theta));
    colors.push(0,0,0,ring?0:.32);
    const next=(i+1)%24;
    if(!ring) indices.push(0,1+next,1+i,1+i,1+next+24,1+i+24,1+i,1+next,1+next+24);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4)); geometry.setIndex(indices);
  return new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
}

// Two thin, soft-sided fans of road spray follow the rear contact patches.
// Vertex alpha fades the trailing edge without billboard textures or particles.
function makeSpray(track, axle) {
  const positions=[], colors=[], indices=[];
  for (const side of [-1,1]) {
    const first=positions.length/3;
    for (const [travel,width,y,alpha] of [[0,.09,.08,.28],[.6,.19,.15,.25],[1.35,.32,.28,.11],[2.25,.43,.40,0]]) {
      for (const edge of [-1,0,1]) {
        positions.push(side*(track+travel*.11)+edge*width, y*(edge? .42:1), axle-travel);
        colors.push(.63,.67,.68,edge?0:alpha);
      }
    }
    for(let row=0;row<3;row++) for(let col=0;col<2;col++) {
      const i=first+3*row+col; indices.push(i,i+3,i+1,i+1,i+3,i+4);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4)); geometry.setIndex(indices);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
  material.forceSinglePass=true;
  return new THREE.Mesh(geometry,material);
}

function makeCar(scene,bmw) {
  const group=new THREE.Group(), p=paintedParts(), gl=paintedParts(), head=paintedParts(), lamps=paintedParts();
  const id=bmw?'bmw-320-e36':'vaz-2109', color=bmw?0x293f78:0x892e30;
  group.name=id; scene.add(group);
  const dark=0x20232b, trim=0x41474c, silver=0xabb7bd, glass=0x507488;
  const w=bmw?.91:.84, rear=bmw?-2.13:-1.84, front=bmw?2.23:2.02;
  const sill=bmw?.68:.71, roof=bmw?1.34:1.40;
  const windshieldBase=bmw?.68:.68, windshieldTop=bmw?.10:.17;
  const backTop=bmw?-.85:-1.00, backBase=bmw?-1.42:-1.67;
  // An angular five-door notchless Samara, and an E36 saloon with a long
  // bonnet and separate boot. Tapered sills and hood edges break up flat faces.
  const rings=[
    [rear,.86*w,sill-.08],[rear+.22,w,sill],[backBase,w,sill+.05],
    [windshieldBase,w,sill+.07],[front-.28,w,sill+.015],[front,.91*w,sill-.09],
  ].map(([z,width,y])=>[[-width*.97,.27,z],[-width,.53,z],[-width*.94,y,z],[width*.94,y,z],[width,.53,z],[width*.97,.27,z]]);
  for(let i=1;i<rings.length;i++) for(let j=0;j<6;j++) {
    const k=(j+1)%6; p.panel(j===5?dark:color,rings[i-1][j],rings[i][j],rings[i][k],rings[i-1][k]);
  }
  p.box(color,0,.49,front-.05,1.82*w,.43,.115);
  p.box(color,0,.47,rear+.045,1.72*w,.41,.105);
  const lower=sill+.075, topW=w*.736, baseW=w*.922;
  p.box(color,0,roof,(backTop+windshieldTop)/2,2*topW,.065,windshieldTop-backTop+.035);
  gl.panel(glass,[-baseW,lower,windshieldBase],[baseW,lower,windshieldBase],[topW,roof-.02,windshieldTop],[-topW,roof-.02,windshieldTop]);
  gl.panel(glass,[baseW,lower,backBase],[-baseW,lower,backBase],[-topW,roof-.02,backTop],[topW,roof-.02,backTop]);
  // Seats and dash sit behind a lightly tinted shell, so the driver's face
  // is still visible to a low-flying bird at the front or side window.
  p.box(dark,0,.80,windshieldBase-.20,baseW*1.93,.11,.29);
  p.add(new THREE.TorusGeometry(.117,.017,5,14),dark,.37,.866,.24,-.30);
  p.box(bmw?0x384551:0x433d37,.37,.89,-.19,.33,.23,.19,-.12);
  p.add(new THREE.CylinderGeometry(.057,.071,.089,8),bmw?0xb78265:0xc79573,.37,.997,-.16);
  for(const s of [-1,1]) {
    p.box(0x32383f,s*.38,.87,-.37,.46,.39,.18,-.15);
    p.box(0x272b30,s*.38,1.09,-.42,.25,.16,.13);
    const a=[s*baseW,lower,windshieldBase], b=[s*topW,roof-.02,windshieldTop];
    const c=[s*topW,roof-.02,backTop],d=[s*baseW,lower,backBase];
    gl.panel(glass,a,b,c,d);
    const pillar=(bottom,top,width)=>{
      p.panel(color,bottom,[bottom[0],bottom[1],bottom[2]+width],[top[0],top[1],top[2]+width],top);
    };
    pillar([a[0],a[1],a[2]-.07],[b[0],b[1],b[2]-.07],.08);
    pillar(d,c,bmw?.14:.18);
    pillar([s*baseW,lower,-.43],[s*topW,roof-.02,-.48],.075);
    for(const z of [.35,-.65]) {
      p.box(dark,s*w*.993,.64,z,.025,.037,.13);
      p.box(trim,s*w*.985,.49,z-.25,.017,.26,.013);
    }
    p.box(dark,s*w*.99,.46,-.08,.035,.065,front-rear-.35);
    p.box(color,s*w*.98,.25,-.06,.105,.12,front-rear-.55);
    if(!bmw) {
      p.box(0xbc9a70,s*(w+.006),.488,-.08,.018,.018,front-rear-.5);
      p.box(0x98664b,s*(w+.006),.457,-.08,.018,.012,front-rear-.5);
    }
    p.box(color,s*(w+.07),.84,.39,.20,.105,.19);
    p.box(silver,s*(w+.07),.845,.299,.147,.06,.012);
    for(const z of [rear+.67,front-.66]) {
      const v=(a,r,lateral)=>[s*(w+lateral),.32+r*Math.sin(a),z+r*Math.cos(a)];
      for(let j=0;j<12;j++) {
        const a=j*Math.PI/12,b=(j+1)*Math.PI/12;
        p.panel(color,v(a,.354,.032),v(b,.354,.032),v(b,.385,-.019),v(a,.385,-.019));
        p.panel(color,v(a,.332,.036),v(b,.332,.036),v(b,.354,.032),v(a,.354,.032));
        p.panel(dark,v(a,.332,.036),v(b,.332,.036),v(b,.332,-.052),v(a,.332,-.052));
      }
    }
    p.box(0x721820,s*w*.61,.59,rear-.025,w*.50,.13,.025);
    p.box(0xeb5b35,s*w*.81,.60,rear-.045,w*.105,.081,.017);
    p.box(0xcfd4d0,s*w*.68,.59,front+.018,w*.49,.14,.026);
    if (!bmw) lamps.box(0xf4dfb1,s*w*.67,.585,front+.054,w*.35,.055,.012);
    lamps.box(0xf64639,s*w*.60,.625,rear-.056,w*.39,.038,.012);
    lamps.box(0xff9827,s*w*.845,.60,front+.058,.065,.057,.010);
    lamps.box(0xff9827,s*w*.81,.60,rear-.060,.076,.057,.010);
    if (bmw) {
      for(const f of [.55,.76]) {
        p.add(new THREE.CylinderGeometry(.065,.065,.028,16),dark,s*w*f,.60,front+.037,Math.PI/2);
        lamps.add(new THREE.CylinderGeometry(.047,.047,.012,16),0xfadcb6,s*w*f,.60,front+.056,Math.PI/2);
      }
      p.box(silver,s*.135,.605,front+.037,.234,.152,.036);
      p.box(dark,s*.135,.605,front+.060,.195,.117,.018);
      for(let k=-2;k<3;k++) p.box(trim,s*.135+k*.031,.605,front+.073,.01,.095,.013);
    } else {
      p.box(0xd67c37,s*w*.86,.59,front+.036,.085,.112,.02);
    }
    for(let k=0;k<3;k++) {
      const z=windshieldBase+.16+k*.075;
      p.box(dark,s*w*.49,sill+.072-(k*.004),z,.17,.011,.029,.045);
    }
    p.box(dark,s*.56,.825,rear+.30,.055,.24,.13);
    p.add(new THREE.CylinderGeometry(.062,.066,.19,10),silver,s*.48,.22,rear+.04,Math.PI/2);
  }
  p.box(bmw?0x28303a:dark,0,.305,front+.06,1.82*w,.16,.15);
  p.box(dark,0,.207,front+.11,1.95*w,.042,.20);
  p.box(dark,0,.32,front+.146,.64,.078,.016);
  if(!bmw) for(let j=0;j<3;j++) p.box(dark,0,.56+j*.034,front+.034,.69,.018,.026);
  addPlate(p,front+.070,1,bmw);addPlate(p,rear-.039,-1,bmw);
  p.box(bmw?dark:color,0,.95,rear+.23,w*1.94,.054,.21);
  for(const s of [-1,1]) p.box(dark,s*w*.94,.967,rear+.23,.031,.083,.22);
  const opaque=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.31,roughness:.36,side:THREE.DoubleSide});
  // The courtyard has no environment cubemap. Only clear-coated paint picks up
  // a soft sky reflection at grazing angles; trim, tyre rubber and occupants don't.
  opaque.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float paintMask = step(.025, abs(diffuseColor.r-diffuseColor.b));
      float grazing = pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),2.5);
      outgoingLight += reflectedLight.indirectDiffuse * (paintMask*grazing*.35)
                     + vec3(.022,.035,.048)*paintMask*grazing;
      #include <opaque_fragment>`);
  };
  const chassis=new THREE.Group(), contactFrame=new THREE.Group();
  group.add(chassis,contactFrame);
  const shell=new THREE.Mesh(p.geometry(),opaque); shell.name=id+'-coachwork'; chassis.add(shell);
  const windscreen=new THREE.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.30,shininess:95,depthWrite:false,side:THREE.DoubleSide});
  windscreen.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(vViewPosition);
      float facing=abs(dot(normal,viewDir));
      vec3 reflection=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
      float sky=smoothstep(-.19,.45,reflection.y);
      outgoingLight += vec3(.16,.22,.29)*(0.18+.82*sky);
      diffuseColor.a = .21 + .32*(1.-facing)*(1.-facing) + .11*sky;
      #include <opaque_fragment>`);
  };
  const windows=new THREE.Mesh(gl.geometry(),windscreen);
  windows.name=id+'-glass'; chassis.add(windows);
  const brakeLight={value:0}, indicators={value:new THREE.Vector2()}, lampMaterial=new THREE.MeshBasicMaterial({vertexColors:true});
  lampMaterial.onBeforeCompile=shader=>{
    shader.uniforms.brakeLight=brakeLight;
    shader.uniforms.indicators=indicators;
    shader.vertexShader='uniform float brakeLight; uniform vec2 indicators;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      if(color.r>4.*color.g) vColor.rgb*=mix(.45,1.65,brakeLight);
      else if(color.g>5.*color.b) vColor.rgb*=mix(.19,2.1,position.x<0.?indicators.x:indicators.y);`);
  };
  const lampsMesh=new THREE.Mesh(lamps.geometry(),lampMaterial);
  lampsMesh.name=id+'-running-lights'; chassis.add(lampsMesh);
  head.add(new THREE.SphereGeometry(.119,10,7),bmw?0xb78265:0xc79573);
  head.add(new THREE.SphereGeometry(.1195,10,5,0,Math.PI*2,0,1.34),0x2a211e);
  head.box(bmw?0xb07960:0xc49476,0,-.013,.111,.044,.052,.04);
  const driver=new THREE.Mesh(head.geometry(),opaque);
  driver.name=id+'-driver'; driver.position.set(.37,1.09,-.15); chassis.add(driver);
  const wheels=new THREE.InstancedMesh(wheelGeometry(bmw),opaque,4);
  const nearWheels=wheels.geometry, farWheels=wheelGeometry(bmw,true);
  wheels.addEventListener('dispose',()=>(wheels.geometry===nearWheels?farWheels:nearWheels).dispose());
  wheels.name=id+'-wheels'; wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Bounding volume includes wheel travel and steering across their four slots.
  wheels.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.35,0),2.5);
  contactFrame.add(wheels);
  const spray=makeSpray(w-.052,rear+.67); spray.name=id+'-road-spray'; contactFrame.add(spray);
  const shadow=contactShadow(w*1.24,(front-rear)*.60);shadow.name=id+'-contact-shadow'; contactFrame.add(shadow);
  return {id,group,chassis,contactFrame,brakeLight,indicators,wheels,nearWheels,farWheels,driver,spray,frontAxle:front-.66,rearAxle:rear+.67,track:w-.052};
}

const radiusAt = (a,b,c) => Math.min(2.4,.28*distance(a,b),.28*distance(b,c));

// Both axles cross the same shallow irregularities in the asphalt.
function roadHeight(x,z) {
  return .011*Math.sin(.82*x+.45*z)+.005*Math.sin(1.62*z-.27*x);
}

function sampleRoute(car, output) {
  const {prev,from,to,next,progress}=car, length=distance(from,to);
  const start=radiusAt(prev,from,to), end=radiusAt(from,to,next);
  const afterStart=progress<start, beforeEnd=length-progress<end;
  const bearing=heading(from,to);
  let x=from.x+(to.x-from.x)*progress/length,z=from.z+(to.z-from.z)*progress/length;
  let yaw=bearing, drift=0;
  if (afterStart || beforeEnd) {
    const inYaw=afterStart?heading(prev,from):bearing, outYaw=afterStart?bearing:heading(to,next);
    const radius=afterStart?start:end, corner=afterStart?from:to;
    const t=afterStart?.5+.5*progress/radius:.5-.5*(length-progress)/radius, u=1-t;
    const ix=Math.sin(inYaw),iz=Math.cos(inYaw),ox=Math.sin(outYaw),oz=Math.cos(outYaw);
    x=corner.x+radius*(t*t*ox-u*u*ix); z=corner.z+radius*(t*t*oz-u*u*iz);
    yaw=Math.atan2(u*ix+t*ox,u*iz+t*oz);
    drift=clamp(turnAngle(inYaw,outYaw)*.47,-.66,.66) * Math.sin(Math.PI*t);
  }
  // Kazakhstan's right-hand traffic. The rear slips towards the outside
  // in the short transition between the approach and the exit of a turn.
  output.x=x-car.lane*Math.cos(yaw); output.z=z+car.lane*Math.sin(yaw);
  output.yaw=yaw; output.drift=drift;
}

// Some of the survey's road mouths overlap before their centre lines share
// a vertex. Reserve actual swept body space there, not only graph junctions.
function forecast(car) {
  const path=[], state={...car};
  for(let i=0;i<17;i++) {
    const pose={}; sampleRoute(state,pose);
    pose.s=Math.sin(pose.yaw); pose.c=Math.cos(pose.yaw);
    path.push(pose);
    state.progress+=car.speed*.18;
    while(state.progress>=distance(state.from,state.to)) {
      state.progress-=distance(state.from,state.to);
      state.prev=state.from; state.from=state.to; state.to=state.next;
      const bearing=heading(state.from,state.to);
      state.next=state.to.links.filter(n=>n!==state.from).reduce((a,b)=>
        Math.abs(turnAngle(bearing,heading(state.to,a)))<Math.abs(turnAngle(bearing,heading(state.to,b)))?a:b);
    }
  }
  return path;
}

function clearance(a,b) {
  const x=b.x-a.x,z=b.z-a.z;
  const c=Math.abs(a.s*b.s+a.c*b.c), s=Math.abs(a.s*b.c-a.c*b.s);
  const length=2.27*(1+c)+1.03*s, width=1.03*(1+c)+2.27*s;
  return Math.max(Math.abs(x*a.s+z*a.c)-length,Math.abs(x*b.s+z*b.c)-length,
    Math.abs(x*a.c-z*a.s)-width,Math.abs(x*b.c-z*b.s)-width);
}

export function createYardTraffic(scene,layout,random=Math.random) {
  const group=new THREE.Group();
  group.name='yard-traffic'; scene.add(group);
  const streets=makeStreets(layout);
  if(!streets.length) return {group,actors:[], update(){}};
  const dummy=new THREE.Object3D();
  const cars=[], actors=[];
  function choose(node,prev,car) {
    let candidates=node.links.filter(n=>n!==prev);
    if(!candidates.length) return prev;
    const peer=cars.find(other=>other!==car);
    if(peer && candidates.length>1) {
      const free=candidates.filter(n=>n!==peer.from && n!==peer.to && n!==peer.next);
      if(free.length) candidates=free;
    }
    // Close to a junction prefer new streets; the same road never becomes
    // permanently forbidden, so successive laps split off in different ways.
    let result=candidates[0], best=-Infinity;
    for(const n of candidates) {
      const score=random()+Math.min(1,((car.mileage||0)-(car.visits.get(n)??-500))/130);
      if(score>best) {result=n;best=score;}
    }
    return result;
  }
  for(const [index,start] of [[0,{x:10.91,z:19.73}],[1,{x:-12.03,z:-62.77}]]) {
    const car=makeCar(group,Boolean(index)), from=streets.reduce((a,b)=>distance(a,start)<distance(b,start)?a:b);
    const to=from.links[index % from.links.length];
    Object.assign(car,{from,to,prev:from.links.find(n=>n!==to),progress:Math.min(1.5,distance(from,to)*.3),sample:{},visits:new Map(),
      mileage:0,speed:index?8.3:7.3,velocity:index?8.3:7.3,lane:.72,roll:0,slide:0,steer:0,
      glance:0,rest:index+2,look:0,signal:0,signalTime:0,signalHold:0});
    car.next=choose(to,from,car);
    cars.push(car);
    actors.push({id:car.id,kind:'car',position:car.group.position});
  }
  let checkIn=0, waiting=null;
  function update(dt,camera,level=5) {
    const step=clamp(dt,0,.2);
    checkIn-=step;
    if(checkIn<=0) {
      checkIn=.14;
      if(cars[0].group.position.distanceToSquared(cars[1].group.position)<38**2) {
        const [a,b]=cars.map(forecast);
        const conflict=a.some((pose,i)=>clearance(pose,b[i])<0);
        if(conflict) {
          const roomA=Math.min(...b.map(p=>clearance(a[0],p)));
          const roomB=Math.min(...a.map(p=>clearance(b[0],p)));
          if(!waiting || Math.min(roomA,roomB)<.2) waiting=roomA>roomB?cars[0]:cars[1];
        } else waiting=null;
      } else waiting=null;
    }
    for(const car of cars) {
      const other=cars[0]===car?cars[1]:cars[0];
      const peerDist=car.group.position.distanceTo(other.group.position);
      const meeting=clamp((24-peerDist)/11,0,1);
      car.lane+=(.72+.42*meeting-car.lane)*(1-Math.exp(-step*3.5));
      const remaining=distance(car.from,car.to)-car.progress;
      const deflection=turnAngle(heading(car.from,car.to),heading(car.to,car.next)), corner=Math.abs(deflection);
      const approach=clamp(1-remaining/(3+car.velocity*.9),0,1);
      if (corner>.51 && remaining<3.6+car.velocity*2) {
        const side=Math.sign(deflection);
        if(car.signal!==side) car.signalTime=0;
        car.signal=side; car.signalHold=.72;
      } else {
        car.signalHold=Math.max(0,car.signalHold-step);
        if(!car.signalHold) car.signal=0;
      }
      if (car.signal) car.signalTime=(car.signalTime+step)%.74;
      let speed=car.speed*(1-.45*approach*Math.min(corner,1.4)-.26*Math.abs(car.slide));
      if(car.from===other.from && car.to===other.to && other.progress>=car.progress) {
        speed*=clamp((other.progress-car.progress-4.7)/5,0,1);
      }
      if(car===waiting) speed=0;
      const previousSpeed=car.velocity;
      // Yield reservations can stop a car immediately. Rejoining traffic takes
      // traction, while the chassis continues settling after a sudden stop.
      car.velocity=Math.min(speed,car.velocity+step*2.7);
      const acceleration=step>0?clamp((car.velocity-previousSpeed)/step,-7,3):0;
      const advance=step*car.velocity;
      car.progress+=advance; car.mileage+=advance;
      while(car.progress>=distance(car.from,car.to)) {
        car.progress-=distance(car.from,car.to); car.prev=car.from; car.from=car.to;
        car.visits.set(car.from,car.mileage); car.to=car.next; car.next=choose(car.to,car.from,car);
      }
      const previousYaw=car.sample.yaw;
      sampleRoute(car,car.sample);
      const {x,z,yaw,drift}=car.sample, near=camera?.position;
      const travel=previousYaw===undefined?0:Math.hypot(x-car.group.position.x,z-car.group.position.z);
      const curvature=travel>.001?turnAngle(previousYaw,yaw)/travel:0;
      car.slide+=(drift*(1-.86*meeting)-car.slide)*(1-Math.exp(-step*11));
      car.roll=(car.roll+travel/.315)%(2*Math.PI);
      car.group.position.set(x,.04,z);
      car.group.rotation.y=yaw+car.slide;
      const distance2=near?(x-near.x)**2+(z-near.z)**2:0;
      car.group.visible=distance2<(level<=3?155:235)**2;
      if(!car.group.visible) continue;
      const wheelRange=(14+level*2.7)*(car.wheels.geometry===car.nearWheels?1.12:1);
      car.wheels.geometry=distance2<wheelRange**2?car.nearWheels:car.farWheels;
      const flash=car.signal && car.signalTime<.37?1:0;
      car.indicators.value.set(car.signal<0?flash:0,car.signal>0?flash:0);
      const response=1-Math.exp(-step*7), wheelbase=car.frontAxle-car.rearAxle;
      const sx=Math.sin(car.group.rotation.y),sz=Math.cos(car.group.rotation.y);
      const frontHeight=roadHeight(x+sx*car.frontAxle,z+sz*car.frontAxle);
      const rearHeight=roadHeight(x+sx*car.rearAxle,z+sz*car.rearAxle);
      const lean=clamp(curvature*car.velocity**2*.008,-.064,.064);
      car.group.rotation.z+=(lean-car.group.rotation.z)*response;
      car.contactFrame.rotation.z=-car.group.rotation.z;
      car.chassis.position.y+=((rearHeight+frontHeight)*.5-car.chassis.position.y)*response;
      const pitch=(rearHeight-frontHeight)/wheelbase-acceleration*.008;
      car.chassis.rotation.x+=(pitch-car.chassis.rotation.x)*response;
      car.brakeLight.value+=((speed<previousSpeed-.01 || car===waiting?1:0)-car.brakeLight.value)*(1-Math.exp(-step*13));
      const steering=clamp(curvature*wheelbase,-.64,.64);
      car.steer+=(steering-car.steer)*(1-Math.exp(-step*11));
      car.spray.visible=level>2 && distance2<65*65 && car.velocity>1 && Math.abs(car.slide)>.11;
      if(car.spray.visible) car.spray.material.opacity=Math.min(.85,1.55*Math.abs(car.slide))*Math.min(1,car.velocity/4);
      car.rest-=step;
      if(car.rest<=0) {car.glance=1.2+random()*1.7;car.rest=4+random()*5;}
      car.glance=Math.max(0,car.glance-step);
      const gaze=near && distance2<45*45 && car.glance>0
        ? clamp(turnAngle(yaw+car.slide,Math.atan2(near.x-x,near.z-z)),-1.02,1.02) : 0;
      car.look+=(gaze-car.look)*(1-Math.exp(-step*5)); car.driver.rotation.y=car.look;
      car.driver.updateMatrix();
      for(let i=0;i<4;i++) {
        const front=i>=2, lateral=(i%2?1:-1)*car.track;
        dummy.position.set(lateral,.319+(front?frontHeight:rearHeight),front?car.frontAxle:car.rearAxle);
        const steer=front?Math.atan2(car.steer,1-lateral*car.steer/wheelbase)-car.slide:0;
        dummy.rotation.set(0,steer,0);dummy.rotateX(car.roll);
        dummy.updateMatrix();car.wheels.setMatrixAt(i,dummy.matrix);
      }
      car.wheels.instanceMatrix.needsUpdate=true;
    }
  }
  update(0,null);
  return {group,actors,update};
}
