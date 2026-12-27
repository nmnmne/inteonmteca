import * as THREE from './vendor/three.module.js';
import { createCityHologram } from './city-hologram.js';
import { createNightDomes } from './night-domes.js';
import { createHouseBackstage } from './house-backstage.js';
import { createHouseSections } from './house-sections.js';
import { createChamberLights } from './night-hypercube.js';
import { createCrowWallContact } from './crow-wall-contact.js';
import { distanceToSegment, pointInRing } from './navigation.js';

const smooth=THREE.MathUtils.smoothstep;

// The distance to the wall drives both walking speed and the optical transition.
// Collisions with trees, fences and furniture are still handled by moveCircle.
export function createPassages(layout) {
  const ring=layout.walkable;
  const walls=createCrowWallContact(layout);
  return function sample(x,z) {
    let edge=Infinity;
    for(let i=0;i<ring.length;i++){
      const a=ring[i], b=ring[(i+1)%ring.length];
      edge=Math.min(edge,distanceToSegment(x,z,a[0],a[1],b[0],b[1]));
    }
    if(pointInRing(x,z,ring)) edge*=-1;
    let house=-1, distance=Infinity;
    for(let i=0;i<layout.buildings.length;i++){
      const d=walls.distanceToHouse(i,x,1.61,z,5);
      if(d<distance) {house=i;distance=d}
    }
    const interior=1-smooth(distance,.32,4.7);
    const city=smooth(edge,-34,3);
    const radius=Math.hypot((x-39)/220,(z+2.5)/240);
    const outer=smooth(radius,.91,1.22);
    // Resist the surface most, keep some drag right across the house.
    // Once clear of the block, cover the longer distances between shells faster.
    const drag=.64+.36*smooth(distance,0,3.8)-.24*(1-smooth(Math.abs(distance),0,1.35));
    const pace=drag*(1+4.4*smooth(edge,6,75));
    return {edge,house,distance,interior,city,outer,radius,pace,amount:Math.max(interior,city)};
  };
}

function groundPlane(scene,clock,beat){
  const grid=new THREE.Mesh(new THREE.PlaneGeometry(860,860),new THREE.ShaderMaterial({
    uniforms:{clock,beat},
    vertexShader:`
      varying vec3 place;
      void main(){
        place=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
      }`,
    fragmentShader:`
      uniform float clock,beat;
      varying vec3 place;
      float line(float d,float px){
        return 1.-smoothstep(.0,px,abs(fract(d+.5)-.5)/max(.00001,fwidth(d)));
      }
      void main(){
        vec2 p=place.xz-vec2(39.,-2.5);
        float r=length(p/vec2(220.,240.));
        if(r>1.65)discard;
        float dist=length(cameraPosition-place);
        float v=p.y/3.464;
        float u=p.x*.25-v*.5;
        float tri=max(max(line(u,.91),line(v,.91)),line(u+v,.91));
        float knot=line(u,2.4)*line(v,2.4);
        float head=fract(.096*length(p)-clock*.18);
        float current=exp(-19.*head);
        vec3 cyan=mix(vec3(.016,.44,.69),vec3(.39,.15,.78),smoothstep(.92,1.17,r));
        vec3 ink=vec3(.002,.011,.035)+cyan*(.12*tri+.63*knot)*(.65+.9*current+.38*beat);
        ink+=cyan*exp(-abs(r-1.)*280.)*.17;
        gl_FragColor=vec4(ink*(1.-smoothstep(27.,254.,dist))*(1.-smoothstep(1.6,1.65,r)),1.);
      }`
  }));
  grid.rotation.x=-Math.PI/2;
  grid.position.set(39,-.025,-2.5);
  grid.name='digital-ground';
  scene.add(grid);
}

// Four thin, walk-through light curtains meet precisely on the original seam.
function border(scene,ring,clock,beat) {
  const positions=[],coords=[];
  let distance=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length];
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(const k of [0,1,2,2,3,0]){
      const end=k===1||k===2, p=end?b:a, y=k>=2?17:0;
      positions.push(p[0],y,p[1]);coords.push(distance+(end?length:0),y);
    }
    distance+=length;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
  const seam=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{clock,beat},
    side:THREE.DoubleSide,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      varying vec2 metres;
      varying vec3 localView;
      void main(){
        metres=uv;
        vec4 v=modelViewMatrix*vec4(position,1.);
        localView=v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 metres;
      varying vec3 localView;
      uniform float clock,beat;
      void main(){
        float range=length(localView);
        float x=metres.x,y=metres.y;
        float seed=fract(sin(floor(x*5.)*17.27)*5341.24);
        float ridge=3.3+1.6*sin(.27*x+.6*clock)+1.2*sin(x*.69-.7*clock)+beat*.94;
        float top=ridge+7.*pow(seed,6.);
        float d=abs(fract(x*5.)-.5);
        float bar=1.-smoothstep(.0,max(.08,fwidth(x)*3.),d);
        float dots=1.-smoothstep(.16,.42,abs(fract(y*5.-clock*(seed+.28))-.5));
        float v=(1.-smoothstep(0.,top,y))*bar*(.085+dots)*(.18+.64*seed);
        float stream=exp(-13.*abs(y-ridge))*(.23+.62*bar);
        float floorRay=.44*exp(-1.65*y)+2.35*exp(-42.*y);
        vec3 dye=mix(vec3(.01,.74,1.),vec3(.92,.26,.56),smoothstep(1.,6.,y));
        gl_FragColor=vec4(dye*(v+stream+floorRay)*(1.-smoothstep(18.,76.,range))*smoothstep(.16,1.6,range),1.);
      }`
  }));
  seam.name='holographic-seam';
  seam.renderOrder=3;
  scene.add(seam);
}

function facetedHouse(building,clock){
  const footprint=new THREE.Shape(building.footprint.map(([x,z])=>new THREE.Vector2(x,-z)));
  const geo=new THREE.ExtrudeGeometry(footprint,{depth:building.heightM,bevelEnabled:false});
  geo.rotateX(-Math.PI/2);
  const material=new THREE.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`
      varying vec3 p;
      varying vec3 bary;
      void main(){
        p=position;
        int corner=gl_VertexID%3;
        bary=corner==0?vec3(1.,0.,0.):corner==1?vec3(0.,1.,0.):vec3(0.,0.,1.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float clock;
      varying vec3 p,bary;
      void main(){
        vec3 px=bary/max(fwidth(bary),vec3(.00001));
        float side=min(min(px.x,px.y),px.z);
        vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
        float rim=1.-abs(dot(normal,normalize(cameraPosition-p)));
        float wave=pow(.5+.5*cos(p.y*.67-clock+p.x*.03),8.);
        vec3 face=mix(vec3(.004,.038,.073),vec3(.056,.026,.13),.5+.45*normal.z);
        vec3 trace=mix(vec3(.035,.63,.94),vec3(.92,.28,.52),wave);
        vec3 tint=face*(1.+rim+wave)+trace*(.72*exp(-side*1.25)+.032*wave);
        gl_FragColor=vec4(tint,1.);
      }`
  });
  const mesh=new THREE.Mesh(geo,material);
  mesh.name='digital-'+building.id;
  return mesh;
}

export function createNightBoundary(world,layout,coarse){
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
  const clock={value:0},beat={value:0};
  const pulse={value:new THREE.Vector4(0,0,0,-1)};
  const sample=createPassages(layout);
  const dark=new THREE.Color(0x020819),black=new THREE.Color(0);
  scene.background=dark.clone();
  const sections=createHouseSections();
  const rooms=new Map();
  const facades=layout.buildings.map(b=>facetedHouse(b,clock));
  scene.add(...facades);
  groundPlane(scene,clock,beat);
  border(scene,layout.walkable,clock,beat);
  const domes=createNightDomes(scene,coarse);
  let city,previous=-1;
  return {
    scene,camera,amount:0,pace:1,
    update(eye,seconds,level){
      const {x,y,z}=eye.position;
      const state=sample(x,z);
      const {edge,house,interior,outer,radius,city:reveal,amount,pace}=state;
      this.pace=pace;
      this.amount=amount;
      this.interior=interior;
      Object.assign(world.scene.userData,{
        virtuality:amount,cityHologram:reveal,houseInterior:interior,
        virtualLayer:outer,outsideOuterDome:radius>=1.65,passagePace:pace
      });
      if(previous!==house && rooms.has(previous))rooms.get(previous).gallery.visible=false;
      previous=house;
      if(amount<=0){
        domes.update(seconds,0,0,0);
        if(city?.root.visible)city.update(0,0,seconds);
        return;
      }
      camera.position.copy(eye.position);
      camera.quaternion.copy(eye.quaternion);
      camera.aspect=eye.aspect;
      camera.fov=eye.fov;
      camera.near=eye.near;
      camera.far=Math.hypot(x-39,z+2.5)+1200;
      camera.updateProjectionMatrix();
      clock.value=seconds;beat.value=level;
      scene.background.copy(dark).lerp(black,smooth(radius,1.,1.65));
      domes.update(seconds,.39+.61*reveal,outer,level);
      if(reveal>0&&!city)city=createCityHologram(scene,layout.walkable,pulse);
      city?.update(reveal*(1-smooth(edge,84,183)),smooth(edge,13,49),seconds);
      for(let i=0;i<facades.length;i++)facades[i].visible=i!==house;
      if(house<0)return;
      if(!rooms.has(house)){
        const gallery=createHouseBackstage(layout.buildings[house],clock,pulse);
        const crystals=createChamberLights(layout.buildings[house],clock,beat);
        gallery.add(crystals);
        scene.add(gallery);
        rooms.set(house,{gallery,crystals});
      }
      const {gallery,crystals}=rooms.get(house);
      gallery.visible=interior>0;
      gallery.material.uniforms.fade.value=.84;
      crystals.material.uniforms.opacity.value=1;
      sections(gallery,layout.buildings[house],x,y,z,interior,seconds);
    },
    dispose(){
      domes.dispose();
      scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});
      scene.clear();
    }
  };
}
