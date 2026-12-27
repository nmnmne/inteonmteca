import * as THREE from './vendor/three.module.js';
import { pointInRing, distanceToSegment } from './navigation.js';
import { createSurfaceLibrary } from './material-textures.js';

const tau = Math.PI * 2;
const up = new THREE.Vector3(0,1,0);

function atlas(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  paint(c.getContext('2d'));
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// A twig with a semi-transparent leaf edge, stems and folded leaf blades.
// The same silhouette is used by the directional light's shadow pass.
function spray(random) {
  return atlas(512,512,ctx => {
    const leaf = (x,y,angle,length,hue) => {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle);
      ctx.scale(length,length*(.55+random()*.46));
      ctx.fillStyle = 'hsl('+hue+',34%,'+(34+random()*34)+'%)';
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.bezierCurveTo(.29,-.47,.73,-.17,1,0);
      ctx.bezierCurveTo(.69,.17,.42,.49,0,0);
      ctx.fill();
      ctx.fillStyle = '#ffffff43';
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.bezierCurveTo(.29,-.47,.73,-.17,1,0);
      ctx.fill();
      ctx.restore();
    };
    for(let i=0;i<18;i++){
      const side = i%2 ? -1 : 1, t=i/18;
      const x=256+16*Math.sin(t*7), y=500-t*388;
      const dx=side*(88+random()*99)*Math.sin(.73+t*2.3);
      const dy=-59-random()*Math.min(175,y-95);
      ctx.strokeStyle='#594d2e';
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+dx,y+dy);
      ctx.stroke();
      for(let j=0;j<20;j++){
        const f=.07+random()*.93;
        leaf(x+dx*f,y+dy*f,Math.atan2(dy,dx)+(random()-.5)*3.2,18+random()*25,55+random()*29);
      }
    }
    ctx.strokeStyle='#544733';
    ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(256,512);
    ctx.bezierCurveTo(284,370,229,206,264,83); ctx.stroke();
  });
}

function meadow(random) {
  return atlas(512,256,ctx => {
    for(let i=0;i<133;i++) {
      const x=70+random()*372;
      const h=35+random()**1.6*185;
      const dx=(random()-.55)*Math.min(h,125);
      ctx.beginPath();
      ctx.moveTo(x,256);
      ctx.quadraticCurveTo(x+dx*.2,256-h*.7,x+dx,256-h);
      ctx.quadraticCurveTo(x+dx*.24+4,256-h*.65,x+5+random()*4,256);
      ctx.fillStyle='hsl('+(48+random()*42)+',38%,'+(27+random()*35)+'%)';
      ctx.fill();
      if (i%10===0) {
        ctx.strokeStyle='#b9a56d';
        ctx.lineWidth=2;
        ctx.beginPath();
        ctx.moveTo(x,256);
        ctx.lineTo(x+dx,256-h);
        ctx.stroke();
        ctx.fillStyle=i%20 ? '#ffe89b' : '#f3edc6';
        for(let j=0;j<9;j++) {
          ctx.beginPath();
          ctx.arc(x+dx+random()*15-8,256-h+random()*12-6,1+random()*3,0,tau);
          ctx.fill();
        }
      }
    }
  });
}

function instances(scene, name, geometry, material, parts) {
  const mesh = new THREE.InstancedMesh(geometry,material,parts.length);
  for(const [i,[matrix,tint]] of parts.entries()) {
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,tint);
  }
  mesh.name = name;
  scene.add(mesh);
}

function leaves(map,time,amplitude) {
  const material = new THREE.MeshLambertMaterial({map,alphaTest:.43,side:THREE.DoubleSide});
  material.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.uniforms.swing = {value:amplitude};
    shader.vertexShader = 'uniform float seconds, swing;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vec3 branch = instanceMatrix[3].xyz;
      float breeze = sin(dot(branch.xz,vec2(.34,.14))+seconds*1.35);
      float tip = sin(seconds*2.3+branch.x*1.13+branch.z*1.9);
      transformed.x += swing*uv.y*(.69*breeze+.31*tip);`);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      // Add a small transmitted component through the tips in backlight.
      outgoingLight = outgoingLight * vec3(.64,1.24,1.55) + diffuseColor.rgb * vec3(.008,.056,.084)*vMapUv.y;
      outgoingLight *= .54 + .46*smoothstep(0.,.61,vMapUv.y);
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = ()=>'street-leaf';
  return material;
}

function treeGroup(scene, trees, bark, foliage, random, coarse, name) {
  const branches=[],sprays=[];
  const pose=new THREE.Object3D();
  function twig(a,b,r,shade) {
    const direction=b.clone().sub(a);
    pose.position.lerpVectors(a,b,.5);
    pose.scale.set(r,direction.length(),r);
    pose.quaternion.setFromUnitVectors(up,direction.normalize());
    pose.updateMatrix();
    branches.push([pose.matrix.clone(),new THREE.Color(shade)]);
  }
  for(const [x,z,height,radius] of trees){
    let prev = new THREE.Vector3(x,0,z);
    const lean = random()-.5;
    const trunk = [prev];
    // Taper and whitewash the trunks. Each branch has a crown of upright and
    // hanging twigs, with its own leaf orientation and light variation.
    for(let i=1;i<=9;i++) {
      const t=i/9;
      const next = new THREE.Vector3(x+lean*t+.09*Math.sin(i),height*.96*t,z+.18*Math.sin(t*4.2));
      twig(prev,next,.022+.19*(1-t*t),i===1 ? 0xf9f6ec : i<8 ? 0xb5b6b7 : 0x7d817d);
      trunk.push(next);
      prev=next;
    }
    const phase=random()*tau;
    for(let j=0;j<23;j++){
      const t=j/23;
      const origin=trunk[Math.floor(2+t*6)];
      const a=j*2.39996+phase;
      const width=radius*(.75+random()*.35)*Math.sin(.81+t*2.14);
      const reach=height*(.085+random()*.14);
      const fork = origin.clone().add(new THREE.Vector3(Math.cos(a)*width*.61,reach*.52,Math.sin(a)*width*.61));
      twig(origin,fork,.027+.059*(1-t),0x908676);
      for(const side of [-1,1]){
        const theta=a+side*.74;
        const tip=fork.clone().add(new THREE.Vector3(Math.cos(theta)*width*.51,reach*.51,Math.sin(theta)*width*.51));
        twig(fork,tip,.036-t*.024,0x806344);
        const count=coarse ? 4 : 7;
        for(let k=0;k<count;k++){
          pose.position.lerpVectors(fork,tip,(k+random())/count);
          pose.position.x+=random()-.5;
          pose.position.z+=random()-.5;
          pose.position.y+=random()-.25;
          pose.rotation.set(random()*2.5-1.25,random()*tau,random()*2.7-1.35);
          const size=(1.03+random()*.84)*(coarse?1.14:1);
          pose.scale.set(size,size*.96,size);
          pose.updateMatrix();
          const color = new THREE.Color(j%8===0 ? 0xf6cb80 : 0xc3ebff);
          sprays.push([pose.matrix.clone(),color.multiplyScalar((.35+random()*.75)*(.74+.47*t))]);
        }
      }
    }
  }
  instances(scene,'street-bark-'+name,new THREE.CylinderGeometry(.91,1,1,coarse?5:7,1,true),bark,branches);
  instances(scene,'street-crowns-'+name,new THREE.PlaneGeometry(1,1,coarse?1:2,coarse?1:2),foliage,sprays);
}

export function addGarden(scene,layout,materials,coarse) {
  let seed = 141998;
  const random = ()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const bark=createSurfaceLibrary()('bark',1,1);
  bark.color.setRGB(1.38,1.34,1.37);
  bark.bumpScale=.046;
  const foliage = leaves(spray(random), scene.userData.grassWind, .043);
  const patches = [
    [[-4.9,10.6,9.1,3.8],[-1.85,7.6,6.1,2.5],[1.55,5.97,10.2,3.3]],
    [[-18.8,20.1,9.7,3.7],[-25.9,22.4,11.3,4.7],[-29.5,26.8,7.2,3.1],[-32,24.8,6.3,2.9]],
    [[2.3,23.5,10.6,4.2],[-2.2,25,11.2,3.8],[11.3,27.2,9.4,3.3],[13.2,28.1,8,2.7]],
    [[-6.3,-4.6,8.2,3.2],[-5.8,-11.3,12.2,3.7],[2.5,-14,8.2,2.8],[2.1,-19.2,9.3,3.4]],
    [[-40,41,9.6,3.8],[-42,57,9.4,3.4],[-41,77,8.5,4.3],[-42,85,11,4.5],[-42,93,9.7,3.3]],
  ];
  const contact=[];
  for (const [i,trees] of patches.entries()) {
    treeGroup(scene,trees,bark,foliage,random,coarse,i);
    trees.forEach(([x,z],k)=>{
      layout.circles.push({id:'avenue-'+i+'-'+k,x,z,radius:.22});
      for (const w of [1.32,4]) {
        const matrix = new THREE.Matrix4().makeRotationX(-Math.PI/2);
        matrix.scale(new THREE.Vector3(w,w,1)).setPosition(x,.056,z);
        contact.push([matrix,new THREE.Color()]);
      }
    });
  }
  instances(scene,'street-root-contact',new THREE.PlaneGeometry(),materials.bakedShadow(1),contact);
  const grass = leaves(meadow(random),scene.userData.grassWind,.086);
  const pose = new THREE.Object3D();
  // Chunk the meadow so distant and off-camera blades aren't rasterised.
  const chunks = new Map();
  for(const patch of layout.landscaping.patches) {
    const xs=patch.polygon.map(p=>p[0]),zs=patch.polygon.map(p=>p[1]);
    const xmin=Math.max(-48,Math.min(...xs)),xmax=Math.min(19,Math.max(...xs));
    const zmin=Math.max(-21,Math.min(...zs)),zmax=Math.min(52,Math.max(...zs));
    if(xmax<=xmin || zmax<=zmin) continue;
    const edges = [patch.polygon,...(patch.holes||[])].flatMap(ring=>ring.map((a,i)=>[...a,...ring[(i+1)%ring.length]]));
    for(let i=0;i<(xmax-xmin)*(zmax-zmin)*(coarse?2.1:4.7);i++){
      const x=xmin+random()*(xmax-xmin),z=zmin+random()*(zmax-zmin);
      if(!pointInRing(x,z,patch.polygon) || patch.holes?.some(r=>pointInRing(x,z,r))) continue;
      const key=Math.floor(x/16)+'-'+Math.floor(z/16);
      if(!chunks.has(key)) chunks.set(key,[]);
      const h=.14+.26*random()+.10*Math.sin(x*1.6+z*.87);
      if(edges.some(e=>distanceToSegment(x,z,...e)<.17+h*.45))continue;
      pose.position.set(x,.04+h*.5,z);
      pose.rotation.set(0,random()*tau,0);
      pose.scale.set(.31+h*1.12,h,1);
      pose.updateMatrix();
      chunks.get(key).push([pose.matrix.clone(),new THREE.Color(0xe4ddca).multiplyScalar(.60+random()*.58)]);
    }
  }
  const plane = new THREE.PlaneGeometry();
  for(const [key,parts] of chunks) instances(scene,'street-meadow-'+key,plane,grass,parts);
}
