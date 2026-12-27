import * as THREE from './vendor/three.module.js';
import { resolveFacadeAnchor } from './site-details.js';
import { roofDeckY, roofParapet, gableProfile } from './roof-geometry.js';

// The left half contains eight rooms, the right half their sheer curtains and
// plants. Independent shifts of the two layers give the view depth as we walk.
function apartmentAtlas(coarse) {
  const size = coarse ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * 4;
  const ctx = canvas.getContext('2d');
  ctx.scale(size / 256, size / 256);
  let seed = 821;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  function rect(color,x,y,w,h) {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  }
  function ellipse(color,x,y,a,b,angle=0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x,y,a,b,angle,0,Math.PI*2);
    ctx.fill();
  }
  function room(tile) {
    const x = 81 + random()*94, y = 41 + random()*31;
    const glow = ctx.createRadialGradient(x,y,10,x,y,220);
    glow.addColorStop(0,'#fff');
    glow.addColorStop(.24,'#e1e1e1');
    glow.addColorStop(.64,'#acacac');
    glow.addColorStop(1,'#595959');
    rect(glow,0,0,256,256);
    // Ceiling, pendant lamp, shelving and books along the back wall.
    rect('#16161633',0,0,256,17);
    rect('#28282866',0,15,256,3);
    if (tile % 3 !== 2) {
      rect('#282828',x-1,0,2,y-13);
      ellipse('#fff',x,y+1,9,10);
      ellipse('#666',x,y,25,17);
      ellipse('#fff',x,y+6,25,9);
    }
    const edge = tile%2 ? 181 : -27;
    rect('#17171770',edge,104,97,152);
    for(let j=0;j<3;j++) {
      const row = 144+j*46;
      rect('#161616',edge,row,97,5);
      for(let i=0;i<9;i++) {
        const height = 13+random()*25;
        if(random()<.22) continue;
        rect(random()>.45?'#282828':'#121212',edge+7+i*9,row-height,7,height);
        rect('#505050',edge+7+i*9,row-height+3,7,2);
      }
    }
    if(tile%2) {
      ellipse('#424242',52,123,20,20);
      ellipse('#989898',52,123,17,17);
      rect('#222',51,111,2,13);
      rect('#222',51,123,10,2);
    } else {
      rect('#272727',164,119,67,48);
      rect('#898989',168,123,59,40);
    }
  }
  function plant(x,base,scale) {
    ctx.save();
    ctx.translate(x,base);
    ctx.scale(scale,scale);
    ctx.lineWidth=2;
    ctx.strokeStyle='#060606';
    for(let i=0;i<8;i++) {
      const dx = (random()-.5)*68, dy = -44-random()*50;
      ctx.beginPath();
      ctx.moveTo(0,-12);
      ctx.quadraticCurveTo(dx*.4,dy,dx,dy);
      ctx.stroke();
      for(const side of [-1,1]) {
        const lean = side*(.5+random()*.84);
        ellipse(random()<.45?'#121212':'#050505',dx+side*7,dy-5,5,12,lean);
      }
    }
    rect('#070707',-16,-23,32,23);
    rect('#131313',-19,-26,38,5);
    ctx.restore();
  }
  function foreground(tile) {
    rect('#fff',0,0,256,256);
    for(let side=0;side<2;side++) {
      ctx.save();
      if(side){ ctx.translate(256,0); ctx.scale(-1,1); }
      const cloth = tile === 0 || tile === 1 ? 80 : 34+random()*114;
      // Light is transmitted through a different number of layers at every fold.
      for(let i=0;i<cloth;i+=2) {
        const bow = i*(.16+.045*random());
        const light = 113 + Math.floor(69*Math.sin(i*.41)+24*Math.cos(i*.84)+random()*24);
        ctx.strokeStyle='rgb('+light+','+light+','+light+')';
        ctx.lineWidth=3.25;
        ctx.beginPath();
        ctx.moveTo(i,0);
        ctx.bezierCurveTo(i,83,i-bow,167,i,252-6*Math.sin(i*.5));
        ctx.stroke();
      }
      ctx.restore();
    }
    rect('#393939',0,0,256,8);
    rect('#101010',0,239,256,17);
    if(tile!==4) plant(tile%3===0 ? 197:59,240,.68+random()*.32);
    if(tile%2===0) plant(tile%3===0 ? 130:192,240,.44);
    if(tile%3!==0) {
      rect('#202020',116,214,11,26);
      ellipse('#181818',121,218,10,11);
      rect('#191919',117,193,8,22);
    }
  }
  for(let i=0;i<16;i++) {
    ctx.save();
    ctx.translate(i%4*256, (3-Math.floor(i/4))*256);
    ctx.beginPath();
    ctx.rect(0,0,256,256);
    ctx.clip();
    (i%4<2 ? room : foreground)(Math.floor(i/4)*2+i%2);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = coarse ? 1 : 4;
  return texture;
}

function nightGlass(atlas,preframed) {
  return new THREE.ShaderMaterial({
    uniforms: { atlas:{value:atlas}, preframed:{value:preframed} },
    vertexShader:`
      attribute vec4 roomData;
      varying vec4 room;
      varying vec2 coord;
      varying vec3 eye;
      varying float front;
      void main() {
        mat4 pane=modelMatrix*instanceMatrix;
        vec3 dir=normalize(cameraPosition-pane[3].xyz);
        eye=vec3(dot(dir,normalize(pane[0].xyz)),dir.y,dot(dir,normalize(pane[2].xyz)));
        room=roomData;
        front=normal.z;
        coord=uv;
        gl_Position=projectionMatrix*viewMatrix*pane*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      uniform bool preframed;
      varying vec4 room;
      varying vec2 coord;
      varying vec3 eye;
      varying float front;
      void main(){
        vec2 point=(coord-.5)*room.xy;
        vec2 edge=room.xy*.5-abs(point);
        // Wooden sash and top lights, measured in metres so narrow loggia
        // windows can share this material with full apartment windows.
        float bar=min(edge.x,edge.y)-.065;
        float post=.032+.022*step(.01,room.w);
        if(room.x>1.17) bar=min(bar,abs(abs(point.x)-room.x*.176)-post);
        else if(room.x>1.) bar=min(bar,abs(point.x)-.021);
        if(room.y>1.1 && (room.x<=1.17 || abs(point.x)>room.x*.176))
          bar=min(bar,abs(point.y-room.y*.196)-post*.85);
        if(preframed) bar=.25;
        float aa=clamp(.53*max(fwidth(point.x),fwidth(point.y)),.002,.058);
        float glass=step(.99,front)*smoothstep(-aa,aa,bar);
        float bevel=1.-smoothstep(.0,.012+aa,abs(bar+.011));
        float inverseDepth=gl_FragCoord.w;
        vec2 shift=eye.xy/max(.62,eye.z);
        vec2 tile=vec2(mod(room.z,2.),floor(room.z*.5));
        vec2 back=clamp(.5+(coord-.5)*.69-.16*shift,.027,.973);
        vec2 drape=clamp(.5+(coord-.5)*.96-.034*shift,.027,.973);
        float wall=texture2D(atlas,(tile+back)*.25).r;
        float veil=texture2D(atlas,(tile+vec2(2.,0.)+drape)*.25).r;
        float glint=pow(1.-clamp(eye.z,.0,1.),3.);
        float blue=.15+.85*fract(room.z*.479);
        float sky=smoothstep(.18,.94,coord.y-.27*eye.y);
        vec3 pane=vec3(.004,.012,.024)*(.1+sky*blue+wall*veil*.64+1.6*glint);
        vec3 frame=vec3(.014,.042,.062)*(.55+bevel*.95+.51*sky);
        float power=room.w*mix(.09,1.,smoothstep(.005,.021,inverseDepth));
        vec3 amber=vec3(2.42,.489,.048)*power;
        pane+=amber*wall*veil;
        frame+=amber*(.002+.014*bevel);
        gl_FragColor=vec4(mix(frame,pane,glass),1.);
      }`,
  });
}

// Static light projections share a single pass per visible building. These
// do not create scene lights or add any cost to the foliage shaders.
function spillMaterial(){
  return new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 bounds;
      varying vec4 windowSize;
      varying vec2 coord;
      void main(){
        coord=uv;
        windowSize=bounds;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 windowSize;
      varying vec2 coord;
      void main(){
        vec2 p=abs(coord-.5);
        float warmth;
        if(windowSize.w<.5) {
          vec2 offset=(p-.125)*windowSize.xy*4.;
          float r=length(max(offset,0.));
          float occlusion=smoothstep(-.04,.02,max(offset.x,offset.y));
          warmth=occlusion*(.22*exp(-r*4.4)+.028*exp(-r*1.6));
          warmth*=1.-smoothstep(.19,.254,max(p.x,p.y));
        } else {
          float d=1.-coord.y;
          float span=p.x*(4.1-2.*d);
          float penumbra=.04+d*.17;
          float falloff=(1.-smoothstep(.5-penumbra,.5+penumbra,span));
          float mullion=smoothstep(.0,penumbra,abs(span-.17));
          warmth=.124*falloff*mix(.24,1.,mullion)*(1.-d)*smoothstep(.0,.11,d);
        }
        float fade=smoothstep(.008,.025,gl_FragCoord.w);
        gl_FragColor=vec4(vec3(1.,.207,.024)*warmth*windowSize.z*fade,1.);
      }`,
  });
}

function spillLight(scene,material,lit) {
  if(!lit.length) return;
  const shapes = [], transforms = [];
  const dummy = new THREE.Object3D();
  for(const {point,nx,nz,width,height} of lit) {
    const yaw=Math.atan2(nx,nz);
    dummy.rotation.set(0,yaw,0);
    dummy.position.set(point.x+nx*.036,point.y,point.z+nz*.036);
    dummy.scale.set(width*4,height*4,1);
    dummy.updateMatrix();
    transforms.push(dummy.matrix.clone());
    shapes.push(width,height,point.power,0);
    if(point.y<2.8) {
      dummy.rotation.set(-Math.PI/2,yaw,0,'YXZ');
      dummy.position.set(point.x+nx*1.9,.059,point.z+nz*1.9);
      dummy.scale.set(width*4,3.8,1);
      dummy.updateMatrix();
      transforms.push(dummy.matrix.clone());
      shapes.push(width,height,point.power,1);
    }
  }
  const geo=new THREE.PlaneGeometry();
  geo.setAttribute('bounds',new THREE.InstancedBufferAttribute(new Float32Array(shapes),4));
  const mesh=new THREE.InstancedMesh(geo,material,transforms.length);
  transforms.forEach((transform,i)=>mesh.setMatrixAt(i,transform));
  mesh.name='window-light-spill';
  scene.add(mesh);
}

function installWindows(world,layout,coarse){
  const {scene}=world;
  const atlas=apartmentAtlas(coarse);
  const glass=nightGlass(atlas,false);
  // Five-storey blocks already have solid frame meshes around their panes.
  const preframedGlass=nightGlass(atlas,true);
  const spill=spillMaterial();
  const house=layout.buildings.find(b=>b.id==='house-14');
  const corner=house.facadeProject.reliefSections.find(s=>s.edgeIndex===9);
  const anchor=resolveFacadeAnchor(layout,{
    buildingId:house.id,edgeIndex:9,alongM:corner.centersM.at(-1)+10.2,offsetM:.09,
  });
  const featured=[4,5].map((floor,i)=>{
    const point=new THREE.Vector3(anchor.x,2.05+floor*house.heightM/house.floors,anchor.z);
    point.power=i===0 ? .98 : 1.10;
    return point;
  });
  const windows=scene.userData.litWindows=[...featured];
  // Deterministic occupation by position, independent of load order.
  function random(x,y,z) {
    const seed=Math.sin(x*531.31+y*179.01+z*85.19)*91832.317;
    return seed-Math.floor(seed);
  }
  const matrix=new THREE.Matrix4();
  function lightBlock(start) {
    const lit=[];
    for (const mesh of scene.children.slice(start)) {
      if(!mesh.isInstancedMesh || !mesh.count ||
         mesh.material.customProgramCacheKey?.()!=='apartment-interior-v1') continue;
      const shape=mesh.geometry.parameters;
      const data=new Float32Array(mesh.count*4);
      const balcony=mesh.name.includes('glazing');
      const preframed=mesh.name.startsWith('five-storey-reference-');
      for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,matrix);
        const m=matrix.elements;
        const x=m[12],y=m[13],z=m[14];
        const width=shape.width*Math.hypot(m[0],m[2]);
        const height=shape.height*m[5];
        const distance=Math.hypot(x-anchor.x,z-anchor.z);
        const focus=distance<.1 ? featured.findIndex(p=>Math.abs(p.y-y)<.1) : -1;
        const seed=random(x,y,z);
        const tile=focus>=0 ? focus : Math.floor(random(z,y,x)*8);
        let power=0;
        if(focus>=0) power=featured[focus].power;
        else if(balcony && distance<3 && Math.abs(y-featured[1].y)<.1) {
          // A weak amber reflection on the nearest loggia end pane.
          power=.095;
        } else if(width>.25 && distance>12 && seed<(balcony ? .011 : .048)) {
          power=(.24+.52*random(y,z,x))*(balcony ? .34 : 1);
        }
        data.set([width,height,tile,power],i*4);
        if(!power) continue;
        const point=featured[focus] || new THREE.Vector3(x,y,z);
        point.power=power;
        if(focus<0) windows.push(point);
        const scale=Math.hypot(m[8],m[10]);
        lit.push({point,nx:m[8]/scale,nz:m[10]/scale,width,height});
      }
      mesh.geometry.setAttribute('roomData',new THREE.InstancedBufferAttribute(data,4));
      mesh.material=preframed ? preframedGlass : glass;
    }
    spillLight(scene,spill,lit);
  }
  lightBlock(0);
  const next=world.loadNextDetail;
  world.loadNextDetail=position=>{
    const start=scene.children.length;
    const pending=next(position);
    lightBlock(start);
    return pending;
  };

  const far=scene.getObjectByName('neighbour-courtyards')?.geometry.attributes.windowLamp;
  if(far) {
    // Neighbouring courtyards use a scalar per vertex of each distant window.
    for(let i=0;i<far.count;i++) far.setX(i,far.getX(i)>.96 ? .28 : 0);
    far.needsUpdate=true;
  }
}

// Small highlights on exposed metal, batched with the rooftop TV aerials.
function roofEdges(scene,layout) {
  const pos=[],rgb=[];
  function segment(a,b,from,to=from) {
    pos.push(...a,...b);
    rgb.push(.09*from,.72*from,from,.09*to,.72*to,to);
  }
  function edge([x,z],[u,v],y,start,end) {
    segment([x,y+.018,z],[u,y+.018,v],start,end);
  }
  function aerial(building,edgeIndex,alongM,height) {
    const base=resolveFacadeAnchor(layout,{buildingId:building.id,edgeIndex,alongM,offsetM:-.58});
    const y=roofDeckY(building);
    const pt=(x,h,d=0)=>[base.x+x*base.nz+d*base.nx,y+h,base.z-x*base.nx+d*base.nz];
    segment(pt(0,0),pt(0,height+.06),.12,.66);
    segment(pt(-1.36,height*.78),pt(1.43,height*.78),.52,.95);
    segment(pt(-.90,height),pt(.89,height),.84,.63);
    segment(pt(-.69,height*.48),pt(.69,height*.48),.17,.54);
    for(let i=0;i<7;i++) {
      const x=-1.24+i*.41;
      const d=.55-.046*i;
      segment(pt(x,height*.78,-d),pt(x,height*.78,d),.14,.6);
    }
    for(const side of [-1,1]) {
      segment(pt(0,height*.68),pt(side*1.47,.05,-1.3),.15,.016);
      segment(pt(0,height),pt(.57*side,height*.92),.54,.18);
    }
  }
  for(const building of layout.buildings) {
    const gable=gableProfile(building);
    if(gable) {
      edge(...gable.ridge,gable.ridgeY,.32,.6);
      for(const row of [gable.left,gable.right]) {
        edge(...row,gable.eaveY,.47,.29);
        for(let i=0;i<2;i++) {
          const [x,z]=row[i], [u,v]=gable.ridge[i];
          segment([x,gable.eaveY+.02,z],[u,gable.ridgeY+.02,v],.28,.72);
        }
      }
      continue;
    }
    const parapet=roofParapet(building);
    const outline=parapet?.outer || building.footprint;
    const top=parapet?.topY || roofDeckY(building);
    outline.forEach((v,i)=>edge(v,outline[(i+1)%outline.length],top,.39,1.14));
    for(const section of building.facadeProject?.reliefSections || []) {
      for(const alongM of section.centersM) {
        const {x,z,nx,nz}=resolveFacadeAnchor(layout,{
          buildingId:building.id,edgeIndex:section.edgeIndex,alongM,offsetM:1.324,
        });
        const at=(u,y,v=0)=>[x+u*nz+v*nx,y,z-u*nx+v*nz];
        const h=building.heightM;
        segment(at(-8.43,h+.15),at(8.43,h+.15),.88,1.63);
        segment(at(-8.43,h-.03),at(8.43,h-.03),.17,.39);
        for(const side of [-1,1]) {
          segment(at(side*8.43,h+.15),at(side*8.43,h+.15,-1.32),1.1,.37);
          for(let floor=1; floor<building.floors;floor++) {
            const level=.45+floor*h/building.floors;
            segment(at(side*3.1,level+.072),at(side*8.05,level+.072),.032,.094);
          }
        }
      }
    }
    if(building.id==='house-14') {
      aerial(building,9,46.2,5.25);
      aerial(building,9,11.4,2.77);
      aerial(building,7,40.5,3.26);
      aerial(building,7,16.3,2.29);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  const lines=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true}));
  lines.name='moonlit-roof-edges';
  scene.add(lines);
}

export function dressHouses(world,layout,coarse) {
  installWindows(world,layout,coarse);
  roofEdges(world.scene,layout);
}
