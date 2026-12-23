import * as THREE from './vendor/three.module.js';
import { pointInRing, distanceToSegment } from './navigation.js';
import { facadeNormal } from './facade-frame.js';
import { addCourtyardFurniture } from './courtyard-furniture.js';
import { uralskGustGLSL } from './weather-field.js';
export { uralskGustGLSL };

function seeded(seed) {
  return () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
}

function polygonBounds(ring) {
  const xs=ring.map(p=>p[0]), zs=ring.map(p=>p[1]);
  return {ring,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs)};
}

function inside(x,z,b) {
  return x>=b.left && x<=b.right && z>=b.top && z<=b.bottom && pointInRing(x,z,b.ring);
}

function nearRing(x,z,b,radius) {
  if(x<b.left-radius || x>b.right+radius || z<b.top-radius || z>b.bottom+radius) return false;
  return inside(x,z,b) || b.ring.some(([ax,az],i)=> {
    const [bx,bz]=b.ring[(i+1)%b.ring.length];
    return distanceToSegment(x,z,ax,az,bx,bz)<radius;
  });
}

export function planUralskGardens(layout) {
  const random=seeded(510230), beds=(layout.landscaping?.patches || []).map(p=>({
    ...polygonBounds(p.polygon), holes:(p.holes || []).map(polygonBounds),
  }));
  const barriers=[...layout.buildings,...(layout.utilityStructures || []),...(layout.obstacles || [])]
    .map(item=>polygonBounds(item.footprint));
  for(const path of layout.landscaping?.paths || []) barriers.push(polygonBounds(path.polygon));
  const roads=[];
  for(const road of layout.roads || []) for(let i=1;i<road.centerline.length;i++) {
    roads.push({a:road.centerline[i-1],b:road.centerline[i],half:(road.widthM || 4)/2});
  }
  const planted=[], trees=[], shrubs=[], furniture=[];
  for(const c of layout.circles || []) planted.push({x:c.x,z:c.z,r:c.radius+1.4});
  function free(x,z,radius) {
    return !barriers.some(b=>nearRing(x,z,b,radius)) &&
      !roads.some(({a,b,half})=>distanceToSegment(x,z,...a,...b)<half+radius) &&
      !planted.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+radius);
  }
  function onLawn(x,z) {
    return beds.some(b=>inside(x,z,b) && !b.holes.some(h=>inside(x,z,h)));
  }
  // Seats and railings face the paths at the edge of a planted front garden.
  // Check intermediate points as well as corners to keep the entrances open.
  for(const building of layout.buildings) {
    const ring=building.footprint;
    let furnished=0;
    for(let i=0;i<ring.length;i++) {
      const a=ring[i], b=ring[(i+1)%ring.length];
      const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
      if(length<11) continue;
      const [nx,nz]=facadeNormal(a,b,ring), tx=dx/length,tz=dz/length;
      for(let along=5+random()*5;along<length-4;along+=10+random()*5) {
        const bench=furnished%3===0, half=bench ? 1.65:3.18, depth=bench ? .61:.10;
        const offset=3.9+random()*3.7;
        const at=(s,d)=>[a[0]+tx*(along+s)+nx*(offset+d),a[1]+tz*(along+s)+nz*(offset+d)];
        const corners=[at(-half,-depth),at(half,-depth),at(half,depth),at(-half,depth)];
        if(![...corners,at(-half*.5,0),at(0,0),at(half*.5,0)].every(([x,z])=>onLawn(x,z)&&free(x,z,.65))) continue;
        furniture.push({id:`garden-${building.id}-${furnished}`,kind:bench?'bench':'garden-fence',footprint:corners});
        barriers.push(polygonBounds(corners)); furnished++;
      }
    }
  }
  // Jittered spacing is independent of frame rate, navigation and device quality.
  const bounds=polygonBounds(layout.walkable);
  function plantGrid(step,radius,callback) {
    for(let x=bounds.left+step*.5;x<bounds.right;x+=step) for(let z=bounds.top+step*.5;z<bounds.bottom;z+=step) {
      const px=x+(random()-.5)*step*.74, pz=z+(random()-.5)*step*.74;
      if(!onLawn(px,pz)||!free(px,pz,radius)) continue;
      planted.push({x:px,z:pz,r:radius});callback(px,pz);
    }
  }
  plantGrid(13.5,2.1,(x,z)=>trees.push({x,z,poplar:random()<.63,height:6+random()*3.8,phase:random()*6.283}));
  plantGrid(6.7,.86,(x,z)=>shrubs.push({x,z,height:.68+random()*.86,phase:random()*6.283}));
  return {trees,shrubs,furniture};
}

// Leaf clusters are cut out of a single repeating warm/silver canopy atlas.
// Rounded irregular sprays against transparent gaps also work from above.
function leafTexture() {
  const size=128, pixels=new Uint8Array(size*size*4), random=seeded(8393);
  for(let i=0;i<pixels.length;i+=4){pixels[i]=139;pixels[i+1]=160;pixels[i+2]=123;}
  for(let spray=0;spray<92;spray++) {
    const a=random()*Math.PI*2,r=Math.sqrt(random());
    const cx=64+49*r*Math.cos(a),cy=64+50*r*Math.sin(a),shade=.65+.35*random();
    for(let leaf=0;leaf<21;leaf++) {
      const angle=random()*6.283,d=Math.sqrt(random())*9,px=cx+d*Math.cos(angle),py=cy+d*Math.sin(angle);
      const rx=1.5+random()*2.8,ry=1.1+random()*2,light=shade*(.64+.35*random())*(1.08-.002*py);
      for(let y=Math.max(0,Math.floor(py-ry));y<Math.min(size,py+ry);y++) for(let x=Math.max(0,Math.floor(px-rx));x<Math.min(size,px+rx);x++) {
        const edge=((x-px)/rx)**2+((y-py)/ry)**2;
        if(edge>1) continue;
        const i=(y*size+x)*4;
        pixels[i]=Math.round(235*light); pixels[i+1]=Math.round(251*light); pixels[i+2]=Math.round(201*light);
        pixels[i+3]=Math.max(pixels[i+3],Math.min(255,Math.round((1-edge)*650)));
      }
    }
  }
  const map=new THREE.DataTexture(pixels,size,size);map.colorSpace=THREE.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}

function crownGeometry() {
  const positions=[],normals=[],uv=[],indices=[];
  // Fold each spray through a raised midrib; a tilted top spray closes the aerial silhouette.
  for(const plane of [0,2,3,1]) {
    const a=plane*Math.PI/3,c=Math.cos(a),s=Math.sin(a),start=positions.length/3;
    for(const [x,y] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5],[0,0]]) {
      const ridge=x===0?.12:0;
      if(plane===3){positions.push(x,y*.23+.12-ridge,y);normals.push(x,.88,y);}
      else {positions.push(x*c-ridge*s,y,x*s+ridge*c);normals.push(x*c-.57*s,.5+y*.3,x*s+.57*c);}
      uv.push(x+.5,y+.5);
    }
    for(const index of [0,1,4,1,3,4,3,2,4,2,0,4]) indices.push(start+index);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.normalizeNormals();return geometry;
}

export function addUralskCourtyard(scene,layout,materials,{walkable=false}={}) {
  const group=new THREE.Group(), plan=planUralskGardens(layout), random=seeded(510439);
  group.name='uralsk-courtyard';scene.add(group);
  addCourtyardFurniture(group,materials,plan.furniture);
  if(walkable){
    layout.obstacles.push(...plan.furniture);
    for (const [i,{x,z,poplar}] of plan.trees.entries()){
      layout.circles.push({id:'avenue-garden-'+i,x,z,radius:poplar ? .17 : .21});
    }
  }
  const pose=new THREE.Object3D(), wood=[], leaves=[], up=new THREE.Vector3(0,1,0),direction=new THREE.Vector3();
  function limb(x,y,z,ex,ey,ez,r,color) {
    direction.set(ex-x,ey-y,ez-z); const length=direction.length();
    pose.position.set((x+ex)/2,(y+ey)/2,(z+ez)/2);pose.scale.set(r,length,r);
    pose.quaternion.setFromUnitVectors(up,direction.divideScalar(length));pose.updateMatrix();wood.push([pose.matrix.clone(),color]);
  }
  function spray(x,y,z,w,h,d,yaw,color) {
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(.08*(random()-.5),yaw,.14*(random()-.5));
    pose.updateMatrix();leaves.push([pose.matrix.clone(),color]);
  }
  const poplarColors=[0x81905a,0x829859,0x9ca965,0x789354],oliveColors=[0xa3afa0,0x99a990,0x859e88,0xb0b998];
  for(const {x,z,height,poplar,phase} of plan.trees) {
    const h=poplar?height:height*.74, palette=poplar?poplarColors:oliveColors;
    const radius=poplar?.17:.21;
    limb(x,.04,z,x-.05,1.02,z+.03,radius*1.1,random()<.66?0xd4cbb2:0x706353);
    limb(x-.05,1.02,z+.03,x+.12,h*.85,z-.09,radius,0x756b56);
    for(let j=0;j<7;j++) {
      const t=j/7,a=phase+j*2.4,reach=(poplar?1.12:1.55)*(.48+.52*Math.sin(Math.PI*(.18+t*.8)));
      const bx=x+Math.cos(a)*reach,bz=z+Math.sin(a)*reach,by=h*(.41+.48*t);
      limb(x,h*(.24+.52*t),z,bx,by,bz,radius*(.42-.19*t),0x726958);
      const width=(poplar?2.45:3.05)*(1-.32*t);
      spray(bx,by+h*.07,bz,width,h*(poplar?.32:.27),width*.91,a,palette[j%4]);
    }
    spray(x+.1,h*.91,z-.09,poplar?1.86:2.55,h*.29,poplar?1.58:2.35,phase,palette[2]);
  }
  const greens=[0x609052,0x728a4a,0x789a5b,0x829860];
  for(const {x,z,height,phase} of plan.shrubs) {
    const lilac=random()<.28;
    for(let j=0;j<4;j++) {
      const a=phase+j*2.4,d=j===3?0:.39;
      spray(x+Math.cos(a)*d,.05+height*(j===3?.67:.44),z+Math.sin(a)*d,
        height*1.30,height*(j===3?.79:.86),height*1.19,a,greens[(j+Math.floor(phase))%4]);
      if(lilac && j!==3) spray(x+Math.cos(a)*.5,height*(.76+random()*.21),z+Math.sin(a)*.5,.28,.32,.27,a,j===1?0xbb9fc3:0x967ea8);
    }
  }
  function instantiate(name,geometry,material,parts) {
    const mesh=new THREE.InstancedMesh(geometry,material,parts.length),tint=new THREE.Color();
    for(let i=0;i<parts.length;i++){mesh.setMatrixAt(i,parts[i][0]);mesh.setColorAt(i,tint.setHex(parts[i][1]));}
    mesh.name=name;mesh.userData.bakedShadowCaster=false;mesh.userData.bakedShadowReceiver=false;mesh.computeBoundingSphere();group.add(mesh);
  }
  const groundShadows=[];
  function shadeRoot({x,z},width) {
    pose.position.set(x,.058,z);pose.rotation.set(-Math.PI/2,0,0);pose.scale.set(width,width*.93,1);
    pose.updateMatrix();groundShadows.push([pose.matrix.clone(),0xffffff]);
  }
  for(const tree of plan.trees) shadeRoot(tree,tree.poplar?4.1:5.0);
  for(const shrub of plan.shrubs) shadeRoot(shrub,shrub.height*2.15);
  instantiate('ural-garden-contact-shade',new THREE.PlaneGeometry(),materials.bakedShadow(.49),groundShadows);
  instantiate('ural-poplar-and-oleaster-trunks',new THREE.CylinderGeometry(.76,1,1,7,1),new THREE.MeshLambertMaterial(),wood);
  const foliage=new THREE.MeshLambertMaterial({map:leafTexture(),alphaTest:.40,side:THREE.DoubleSide});
  foliage.onBeforeCompile=shader=>{
    shader.uniforms.gardenSeconds=scene.userData.grassWind || {value:0};
    shader.vertexShader='uniform float gardenSeconds;\n'+uralskGustGLSL+'\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      float gust=uralskGust(root,gardenSeconds);
      float flutter=sin(gardenSeconds*2.1+root.x*.27+root.y*.14);
      float sway=(.018*flutter+.088*gust)*(.72+position.y);
      vec2 wind=vec2(.83,.36);
      transformed.x += sway*dot(wind,instanceMatrix[0].xz)/max(length(instanceMatrix[0].xz),.01);
      transformed.z += sway*dot(wind,instanceMatrix[2].xz)/max(length(instanceMatrix[2].xz),.01);`);
  };
  foliage.customProgramCacheKey=()=>'ural-sprays-gust-v1';
  const crown=crownGeometry();
  instantiate('ural-poplar-oleaster-and-lilac',crown,foliage,leaves);
  group.userData.setQuality=level=>crown.setDrawRange(0,level<=2?24:level<=5?36:48);
  group.userData.summary={trees:plan.trees.length,shrubs:plan.shrubs.length,
    benches:plan.furniture.filter(f=>f.kind==='bench').length, fences:plan.furniture.filter(f=>f.kind==='garden-fence').length};
  return group;
}
