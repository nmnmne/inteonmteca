import * as THREE from './vendor/three.module.js';
import { pointInRing } from './navigation.js';

// Continuous wall-space mottling spans adjacent pieces of the same facade.
// The broader layer varies the brick scan, the narrow one suggests runoff.
function patina(material) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader,renderer) {
    prior.call(this,shader,renderer);
    shader.vertexShader = 'varying vec3 agedPosition;\n'+shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec4 pos = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        pos=instanceMatrix*pos;
      #endif
      agedPosition=(modelMatrix*pos).xyz;`);
    shader.fragmentShader='varying vec3 agedPosition;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 facade=vec2(dot(agedPosition.xz,vec2(.63,.78)),agedPosition.y);
      float streak=texture2D(map,facade*vec2(.43,.076)).g;
      float wear=texture2D(map,facade*vec2(.111,.097)).g;
      float damp=1.-smoothstep(.0,.89,agedPosition.y+.46*(wear-.35));
      float wash=.49*streak+.51*wear;
      diffuseColor.rgb *= mix(vec3(.57,.48,.41),vec3(1.13),smoothstep(.11,.52,wash));
      diffuseColor.rgb *= mix(vec3(1.),vec3(.46,.43,.33),damp);`);
  };
  material.customProgramCacheKey=()=>key+'-street-patina';
}

function fallenLeaves(scene,layout,random) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    0,.006,-.08, -.028,0,-.026, -.034,.006,.02, 0,.008,.072, .029,.012,.018, .032,0,-.03, 0,.013,0,
  ],3));
  geometry.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6]);
  geometry.computeVertexNormals();
  const leaves=[];
  for(const tree of layout.circles.filter(c=>/^avenue-\d/.test(c.id))){
    for(let i=0;i<94;i++){
      const a=random()*Math.PI*2;
      const r=.68+random()*5.4;
      const x=tree.x+Math.cos(a)*r,z=tree.z+Math.sin(a)*r;
      if(layout.buildings.some(b=>pointInRing(x,z,b.footprint)))continue;
      const lawn=layout.landscaping.patches.some(p=>pointInRing(x,z,p.polygon));
      leaves.push([x,lawn ? .05 : .029,z]);
    }
  }
  const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshLambertMaterial({side:THREE.DoubleSide}),leaves.length);
  const pose=new THREE.Object3D();
  const shades=[0xafa643,0x806137,0x9a8b48,0xb4a153,0x604e2c,0x775436,0x94613c];
  leaves.forEach(([x,y,z],i)=>{
    pose.position.set(x,y,z);
    pose.rotation.set(0,random()*6.28,random()*.13);
    pose.scale.setScalar(.41+random()*.66);
    pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
    mesh.setColorAt(i,new THREE.Color(shades[i%shades.length]));
  });
  mesh.name='street-leaves';
  scene.add(mesh);
}

function chalk(scene,random) {
  const c=document.createElement('canvas');
  c.width=384;
  c.height=1024;
  const ctx=c.getContext('2d');
  ctx.strokeStyle='#e1ddc2';
  ctx.lineWidth=7;
  ctx.lineJoin='round';
  ctx.font='italic 69px Georgia';
  ctx.textAlign='center';
  let y=989;
  let number=1;
  for(const lanes of [1,1,2,1,2,1,2]){
    for(let i=0;i<lanes;i++){
      const x=191+146*(i+.5-.5*lanes);
      ctx.beginPath();
      ctx.moveTo(x-71+random()*4,y+random()*3);
      ctx.lineTo(x-74+random()*6,y-135+random()*5);
      ctx.lineTo(x+72+random()*4,y-133);
      ctx.lineTo(x+73+random()*6,y+random()*4);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle=number%2?'#b0d1d1':'#e5c4ba';
      ctx.fillText(number++,x,y-44+random()*8);
    }
    y-=134;
  }
  const pixels=ctx.getImageData(0,0,c.width,c.height);
  for(let i=3;i<pixels.data.length;i+=4)pixels.data[i]*=.07+.81*random();
  ctx.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const drawing=new THREE.Mesh(new THREE.PlaneGeometry(1.45,3.98),
    new THREE.MeshLambertMaterial({map,transparent:true,opacity:.67,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  drawing.name='street-chalk';
  drawing.rotation.set(-Math.PI/2,0,1.97);
  drawing.position.set(-5.83,.03,15.92);
  scene.add(drawing);
}

export function weatherSurfaces({scene,materials},layout,random){
  const curbs=scene.getObjectByName('lawn-curbs');
  const curb=materials.concrete(1,.22);
  curb.color.setHex(0xc8beac);
  curb.bumpScale=.027;
  curbs.material=curb;
  const curbUV=curbs.geometry.attributes.uv;
  for(let i=0;i<curbUV.count;i++){
    const side=i<8;
    curbUV.setX(i,curbUV.getX(i)*(side ? .18 : 1));
  }
  const asphalt=materials.asphalt();
  asphalt.color.setRGB(1.34,1.24,1.08);
  const mineral=new Set();
  scene.traverse(m=>{
    if(!m.isMesh||!m.material?.map)return;
    if(m.name==='music-wall' || m.name.startsWith('house14-relief-brick') || m.name.startsWith('house14-relief-panel'))mineral.add(m.material);
  });
  mineral.forEach(patina);
  fallenLeaves(scene,layout,random);
  chalk(scene,random);
}
