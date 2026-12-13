import { pointInRing } from './navigation.js';
import { createSectionRooms } from './four-space-room.js';
import { createFourSpaceModel } from './four-space-model.js';
import * as THREE from './vendor/three.module.js';

const sectionSpacing = 9.4;
const smooth = t => { t = Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };

// Each pendant is a pair of pierced metal crowns around a cut-glass lamp.
// The blades, their folded ridges and the lamp retain their own silhouettes
// even on the direct mobile renderer. All fixtures in the house share a draw.
function createPendants(capacity) {
  const vertices=[], parts=[];
  const polar=(radius,y,angle)=>[radius*Math.cos(angle),y,radius*Math.sin(angle)];
  function tri(a,b,c,part) { vertices.push(...a,...b,...c);parts.push(part,part,part); }
  function band(profile,sides,part) {
    for(let i=0;i<sides;i++) for(let j=1;j<profile.length;j++) {
      const a=i*2*Math.PI/sides,b=(i+1)*2*Math.PI/sides;
      const [r0,y0]=profile[j-1],[r1,y1]=profile[j];
      const p=polar(r0,y0,a),q=polar(r0,y0,b),s=polar(r1,y1,a),t=polar(r1,y1,b);
      tri(p,q,s,part);tri(s,q,t,part);
    }
  }
  band([[.018,1.04],[.018,.49],[.14,.45],[.14,.39],[.085,.36]],10,0);
  band([[.015,.37],[.11,.26],[.18,.03],[.15,-.12],[.024,-.36]],10,1);
  band([[.11,-.33],[.12,-.36],[.042,-.42],[.012,-.52]],10,0);
  function blade(angle,inner) {
    const profile=inner ? [[.095,.39,-.56],[.19,.24,-.26],[.27,-.015,.02],[.20,-.23,.25],[.095,-.36,.55]]
      : [[.10,.42,-.75],[.29,.24,-.43],[.38,.015,-.03],[.27,-.21,.40],[.105,-.36,.70]];
    const side=inner ? .09 : .23;
    let prev;
    for (const [radius,height,twist] of profile) {
      const a=angle+twist;
      const row=[polar(radius,height,a-side),polar(radius+.031,height,a),
        polar(radius,height,a+side),polar(radius+.006,height,a+side+.035)];
      if (prev) for(let j=0;j<3;j++) {
        const part=inner ? 4 : j===2 ? 3 : 2;
        tri(prev[j],row[j],prev[j+1],part);tri(prev[j+1],row[j],row[j+1],part);
      }
      prev=row;
    }
  }
  for(let i=0;i<7;i++) blade(i*2*Math.PI/7,false);
  const lowCount=parts.length;
  for(let i=0;i<7;i++) blade((i+.5)*2*Math.PI/7,true);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('lampPart',new THREE.Float32BufferAttribute(parts,1));
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,forceSinglePass:true,
    uniforms:{seconds:{value:0}},
    vertexShader:`
      attribute float lampPart; varying float part,fade; varying vec3 worldPos,radial;
      uniform float seconds;
      void main(){
        part=lampPart; fade=instanceColor.r;
        vec3 p=position;
        float speed=part>.5 ? (part>3.5 ? -.34 : part>1.5 ? .23 : -.17) : 0.;
        float turn=speed*(seconds+instanceColor.g);
        float c=cos(turn),s=sin(turn);p.xz=mat2(c,s,-s,c)*p.xz;
        worldPos=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;
        radial=mat3(modelMatrix*instanceMatrix)*vec3(p.x,0.,p.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
      }`,
    fragmentShader:`
      varying float part,fade; varying vec3 worldPos,radial;
      void main(){
        // Coverage fade leaves real depth between both crowns as the room draws.
        if(fade<1. && fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)))>fade) discard;
        vec3 eye=normalize(cameraPosition-worldPos);
        vec3 n=normalize(cross(dFdx(worldPos),dFdy(worldPos)));
        n=faceforward(n,-eye,n);
        vec3 curve=normalize(radial);
        n=normalize(mix(n,faceforward(curve,-eye,curve),part>1.5 ? .32 : .10));
        vec3 r=reflect(-eye,n);
        float sky=.5+.5*r.y;
        float stripe=dot(r,vec3(.69,.31,.65));
        float glint=1./(1.+70.*(stripe-.22)*(stripe-.22));
        float edge=1.-abs(dot(n,eye));
        float narrow=glint*glint*glint;
        vec3 color=mix(vec3(.062,.025,.009),vec3(.83,.41,.13),sky*sky)+vec3(.95,.75,.45)*narrow;
        if(part>.5 && part<1.5) color=mix(vec3(.49,.16,.036),vec3(1.,.93,.74),.30+.7*max(sky,glint));
        if(part>1.5 && part<2.5) color=mix(vec3(.010,.041,.046),vec3(.066,.52,.45),sky*sky)+vec3(.70,.63,.36)*narrow+vec3(.15,.077,.19)*edge;
        if(part>3.5) color=mix(vec3(.093,.016,.046),vec3(.50,.19,.28),sky*sky)+vec3(1.,.72,.47)*narrow;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.InstancedMesh(geometry,material,capacity);
  mesh.name='gallery-pendants';mesh.frustumCulled=false;mesh.count=0;
  mesh.userData.bakedShadowCaster=mesh.userData.bakedShadowReceiver=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return {mesh,lowCount,highCount:parts.length};
}

// Find the opposite wall of the same wing. A ray stops at the first wall,
// including an inside corner of the L-shaped house.
function spanAcross(x,z,nx,nz,ring) {
  let span=Infinity;
  for (let i=0;i<ring.length;i++) {
    const [ax,az]=ring[i], [bx,bz]=ring[(i+1)%ring.length];
    const dx=bx-ax, dz=bz-az, det=nx*dz-nz*dx;
    if (Math.abs(det)<1e-7) continue;
    const t=((ax-x)*dz-(az-z)*dx)/det;
    const v=((ax-x)*nz-(az-z)*nx)/det;
    if (t>.02 && v>=0 && v<=1) span=Math.min(span,t);
  }
  return span;
}

export function mapHouseSections(house) {
  const ring=house.footprint;
  const walls=ring.map(([x,z],i)=>{
    const [bx,bz]=ring[(i+1)%ring.length], dx=bx-x, dz=bz-z;
    const length=Math.hypot(dx,dz);
    return {x,z,ux:dx/length,uz:dz/length,length};
  }).sort((a,b)=>b.length-a.length);
  const sites=[];
  for (const {x,z,ux,uz,length} of walls) {
    if (length<4.5) continue;
    const count=Math.max(1,Math.round(length/sectionSpacing));
    for (let j=0;j<count;j++) {
      const u=(j+.5)*length/count, bx=x+ux*u, bz=z+uz*u;
      const side=pointInRing(bx-uz*.08,bz+ux*.08,ring)?1:-1;
      const span=spanAcross(bx,bz,-uz*side,ux*side,ring);
      if (!Number.isFinite(span) || span<3) continue;
      const depth=Math.min(span/2,6.6);
      const cx=bx-uz*side*depth, cz=bz+ux*side*depth;
      if (sites.some(s=>Math.hypot(s.x-cx,s.z-cz)<sectionSpacing*.71)) continue;
      let sx=Math.min(1,length/count/9), sz=Math.min(1,(depth-.25)/6.4);
      // Keep the complete section in the footprint at bends and tapered ends.
      const fits=()=>[-1,0,1].every(i=>[-1,0,1].every(j=>
        pointInRing(cx+ux*4.4*sx*i-uz*6.4*sz*j,cz+uz*4.4*sx*i+ux*6.4*sz*j,ring)));
      while (sx>.28 && !fits()) { sx*=.86;sz*=.86; }
      if (!fits()) continue;
      sites.push({x:cx,z:cz,ux,uz,sx,sz});
    }
  }
  return sites;
}

// Chamber positions belong to the survey, including their storey. Only nearby
// sections need a live mesh. New slots enter at zero opacity on both axes.
export function createHouseSections() {
  const maps=new WeakMap(), slots=[];
  const mount=new THREE.Object3D(), lampState=new THREE.Color();
  let pendants;
  return function update(gallery,house,x,y,z,visibility,seconds,entryDraw=1) {
    const wanted=[];
    const quality=Number(globalThis.document?.documentElement?.dataset.graphicsLevel)||5;
    if (gallery && visibility>.001) {
      let sites=maps.get(house);
      if (!sites) { sites=mapHouseSections(house);maps.set(house,sites); }
      const floors=house.floors || Math.max(1,Math.round(house.heightM/2.8));
      const height=house.heightM/floors;
      const level=Math.floor(y/height);
      for (const site of sites) {
        const dx=x-site.x, dz=z-site.z;
        const along=site.ux*dx+site.uz*dz, across=-site.uz*dx+site.ux*dz;
        const attenuation=1-smooth((Math.hypot(along,across*.55)-5)/6);
        if (!attenuation) continue;
        for (let f=Math.max(0,level-1);f<=Math.min(floors-1,level+1);f++) {
          const vertical=1-smooth((Math.abs(y/height-f-.5)-.32)/.38);
          const alpha=visibility*attenuation*vertical;
          if (alpha>.003) {
            const dy=y-(f+.5)*height;
            wanted.push({site,f,height,along,across,alpha,distanceSq:dx*dx+dz*dz+dy*dy});
          }
        }
      }
    }
    if (pendants) {
      pendants.mesh.visible=false;
      const oldGallery=pendants.mesh.parent;
      if(oldGallery && oldGallery!==gallery) {
        for(const light of oldGallery.material?.uniforms?.pendants?.value || []) light.w=0;
      }
    }
    const lights=gallery?.material?.uniforms?.pendants?.value;
    if (lights) for (const light of lights) light.w=0;
    if (gallery?.material?.uniforms?.detail) gallery.material.uniforms.detail.value=quality;
    if (wanted.length) {
      const low=quality<=3, capacity=8;
      pendants??=createPendants(capacity);
      const {mesh}=pendants;
      if (mesh.parent!==gallery) gallery.add(mesh);
      mesh.geometry.setDrawRange(0,low ? pendants.lowCount : pendants.highCount);
      mesh.material.uniforms.seconds.value=seconds;
      mesh.count=0;
      // Prioritize the two fixtures whose pools of light reach the camera.
      wanted.sort((a,b)=>a.distanceSq-b.distanceSq);
      for (const {site,f,height,alpha} of wanted) {
        const intensity=alpha*smooth((entryDraw-.38)/.58);
        if (mesh.count>=capacity || intensity<(low ? .075 : .018)) continue;
        const dx=-.92*site.sx,dz=-.52*site.sz;
        mount.position.set(site.x+site.ux*dx-site.uz*dz,f*height+.16+2.51*(height-.32)/4,site.z+site.uz*dx+site.ux*dz);
        const azimuth=Math.atan2(site.uz,site.ux),phase=site.x*.17+site.z*.09+f;
        mount.rotation.y=-azimuth;mount.updateMatrix();
        mesh.setMatrixAt(mesh.count,mount.matrix);
        mesh.setColorAt(mesh.count,lampState.setRGB(intensity,phase,0));
        if(lights && mesh.count<lights.length) {
          lights[mesh.count].set(mount.position.x,mount.position.y,mount.position.z,intensity);
          gallery.material.uniforms.lampAngle.value.setComponent(mesh.count,azimuth+.23*(seconds+phase));
        }
        mesh.count++;
      }
      mesh.visible=mesh.count>0;
      if(mesh.visible) {mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
    }
    for (const slot of slots) {
      slot.active = wanted.some(entry=>slot.site===entry.site && slot.f===entry.f);
      if (!slot.active) slot.section.group.visible=false;
    }
    for (const {site,f,height,along,across,alpha} of wanted) {
      let slot=slots.find(s=>s.active && s.site===site && s.f===f);
      if (!slot) {
        slot=slots.find(s=>!s.active);
        if (!slot) {
          const section=createSectionRooms(), model=createFourSpaceModel();
          section.group.add(model.group);
          model.group.position.set(-1.83,1.72,-1.00);
          slot={section,model};slots.push(slot);
        }
        slot.active=true;slot.site=site;slot.f=f;
        const group=slot.section.group;
        gallery.add(group);
        group.position.set(site.x,f*height+.16,site.z);
        group.rotation.y=-Math.atan2(site.uz,site.ux);
        group.scale.set(site.sx,(height-.32)/4.0,site.sz);
        // The wall display stays metric even when the corridor fits a narrow wing.
        slot.model.group.scale.set(1/group.scale.x,1/group.scale.y,1/group.scale.z);
      }
      const phase=across*.25+along*.105+(y/height-f-.5)*.56;
      const w=.92*Math.sin(phase+.15*Math.sin(seconds*.17+f));
      const rotation=.24*Math.sin(phase*.62+seconds*.09);
      slot.section.update(w,rotation,alpha,entryDraw,quality);
      slot.model.update(w,rotation,alpha*smooth((entryDraw-.48)/.48));
    }
  };
}
