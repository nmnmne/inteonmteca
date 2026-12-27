import * as THREE from './vendor/three.module.js';
import { addGarden } from './street-garden.js?v=rain1';
import { resolveFacadeAnchor } from './site-details.js';
import { parkCars } from './street-cars.js';
import { weatherSurfaces } from './street-surfaces.js';

function label(width,height,paint){
  const c = document.createElement('canvas');
  c.width=width; c.height=height;
  paint(c.getContext('2d'));
  const texture=new THREE.CanvasTexture(c);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return new THREE.MeshStandardMaterial({map:texture,roughness:.72});
}

function enamel(number){
  return label(384,320,ctx=>{
    ctx.fillStyle='#183d65';
    ctx.fillRect(0,0,384,320);
    ctx.strokeStyle='#e2e8de';
    ctx.lineWidth=7;
    ctx.strokeRect(13,13,358,294);
    ctx.fillStyle='#e7e6d9';
    ctx.font='bold 34px Arial';
    ctx.textAlign='center';
    ctx.fillText('ЖДАНОВА',192,69);
    ctx.fillRect(44,91,296,4);
    ctx.font='bold 228px Arial';
    ctx.fillText(number,192,277);
    for(const x of [30,354]) for(const y of [30,290]){
      ctx.beginPath(); ctx.arc(x,y,6,0,Math.PI*2);
      ctx.fillStyle='#807762'; ctx.fill();
    }
  });
}

function board(random){
  return label(512,512,ctx=>{
    ctx.fillStyle='#38545a'; ctx.fillRect(0,0,512,512);
    ctx.fillStyle='#e5dcc3'; ctx.font='bold 29px Arial';
    ctx.fillText('О Б Ъ Я В Л Е Н И Я',70,51);
    const titles=['РЕМОНТ','Ищу кота','СОБРАНИЕ','Кассеты','ВНИМАНИЕ','Продам','Утеряны ключи','Куплю','Обмен','Помощь','ВОДА','Радио','Гитара'];
    titles.forEach((text,i)=>{
      const x=18+(i*157)%350,y=72+(i*85)%320;
      const w=120+random()*49,h=97+random()*64;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate((random()-.5)*.24);
      ctx.fillStyle=['#a4aaa2','#dfd8c6','#c2d0d5','#e9d39f'][i%4];
      ctx.shadowColor='#18202088'; ctx.shadowBlur=6;
      ctx.fillRect(0,0,w,h);
      ctx.shadowBlur=0;
      ctx.fillStyle=i%4 ? '#26313d' : '#823424'; ctx.font='bold 20px Arial';
      ctx.fillText(text,8,24,w-16);
      ctx.fillStyle='#595959';
      for(let j=35;j<h-30;j+=9)ctx.fillRect(8,j,(w-20)*(.49+.51*random()),3);
      if(i%2)for(let k=9;k<w;k+=12)ctx.fillRect(k,h-24,1.5,23);
      ctx.restore();
    });
  });
}

// Keep even tiny parts such as wire clips and spokes in a handful of batches.
// A local frame lets the same details follow any surveyed wall or parking bay.
function partsFor(scene,coarse){
  const frame=new THREE.Object3D(), part=new THREE.Object3D();
  const batches=new Map();
  const up=new THREE.Vector3(0,1,0);
  const shapes={
    box:new THREE.BoxGeometry(), tube:new THREE.CylinderGeometry(1,1,1,coarse?5:8,1,true),
    disk:new THREE.CylinderGeometry(1,1,1,coarse?14:24), tyre:new THREE.TorusGeometry(.23,.081,coarse?6:10,coarse?17:32),
    dome:new THREE.SphereGeometry(1,coarse?5:8,coarse?4:6),
    cycleTyre:new THREE.TorusGeometry(.317,.023,6,36),
    wheelRim:new THREE.TorusGeometry(.294,.009,5,36),
  };
  function add(shape,color){
    part.updateMatrix();
    const key=shape+'-'+Math.floor(frame.position.z/29);
    if(!batches.has(key)) batches.set(key,{shape,list:[]});
    batches.get(key).list.push([new THREE.Matrix4().multiplyMatrices(frame.matrix,part.matrix),new THREE.Color(color)]);
  }
  function orient(x,z,yaw){
    frame.position.set(x,0,z);
    frame.rotation.set(0,yaw,0);
    frame.updateMatrix();
  }
  function box(x,y,z,w,h,d,color,rx=0,ry=0,rz=0){
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    part.rotation.set(rx,ry,rz);
    add('box',color);
  }
  function rod(a,b,r,color,disk=false){
    const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b);
    const delta=to.clone().sub(from);
    part.position.lerpVectors(from,to,.5);
    part.scale.set(r,delta.length(),r);
    part.quaternion.setFromUnitVectors(up,delta.normalize());
    add(disk?'disk':'tube',color);
  }
  function sign(x,y,z,w,h,material){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
    mesh.position.set(x,y,z).applyMatrix4(frame.matrix);
    mesh.rotation.copy(frame.rotation);
    scene.add(mesh);
  }
  function curve(a,b,slack,r,color){
    const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b);
    let last=a;
    for(let i=1;i<=16;i++) {
      const t=i/16;
      const next=new THREE.Vector3().lerpVectors(from,to,t);
      next.y-=slack*4*t*(1-t);
      rod(last,next.toArray(),r,color);
      last=next.toArray();
    }
  }
  function sphere(x,y,z,w,h,d,color){
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    part.rotation.set(0,0,0);
    add('dome',color);
  }
  function tyre(x,y,z){
    part.position.set(x,y,z);
    part.rotation.set(0,0,0);
    part.scale.setScalar(1);
    add('tyre',0x222326);
  }
  function bake(){
    const material=new THREE.MeshStandardMaterial({roughness:.69,metalness:.08});
    for(const [key,{shape,list}] of batches){
      const mesh=new THREE.InstancedMesh(shapes[shape],material,list.length);
      for(const [i,[matrix,tint]] of list.entries()){
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,tint);
      }
      mesh.name='street-details-'+key;
      scene.add(mesh);
    }
  }
  function ring(x,y,z,shape,color){
    part.position.set(x,y,z);
    part.rotation.set(0,0,0);
    part.scale.setScalar(1);
    add(shape,color);
  }
  return {orient,box,rod,curve,sphere,tyre,sign,bake,frame,ring};
}

function addBicycle(layout,p){
  const {rod,ring,box,sphere}=p;
  const rubber=0x202021,chrome=0xbbbab2,paint=0x306476;
  p.orient(-5.68,11.31,.64);
  for(const x of [-.56,.56]){
    ring(x,.389,0,'cycleTyre',rubber);
    ring(x,.389,0,'wheelRim',chrome);
    rod([x,.389,-.07],[x,.389,.07],.029,chrome);
    for(let i=0;i<20;i++){
      const a=i/20*Math.PI*2;
      rod([x,.389,i%2?.041:-.041],[x+.293*Math.cos(a),.389+.293*Math.sin(a),0],.0032,chrome);
    }
  }
  const seat=[-.205,.887,0],head=[.431,.905,0],hub=[-.05,.344,0];
  for(const [a,b] of [[seat,head],[seat,hub],[head,hub]]) rod(a,b,.021,paint);
  for(const side of [-1,1]){
    rod([.56,.39,.062*side],[.422,.928,0],.013,paint);
    rod([-.56,.39,.062*side],seat,.013,paint);
    rod([-.56,.39,.062*side],hub,.013,paint);
    rod([-.05,.344,.094*side],[-.05,.344+side*.17,.094*side],.011,chrome);
    box(-.05,.344+side*.17,.164*side,.091,.032,.131,rubber);
    rod([.46,1.072,.2*side],[.365,1.089,.27*side],.019,rubber);
  }
  rod(seat,[-.242,1.003,0],.016,chrome);
  sphere(-.248,1.026,0,.131,.045,.089,0x44332b);
  rod(head,[.398,1.068,0],.018,chrome);
  rod([.446,1.077,-.22],[.446,1.077,.22],.014,chrome);
  rod([-.051,.344,-.015],[-.051,.344,.024],.093,chrome,true);
  rod(hub,[-.215,.041,.219],.012,0x4a4b4c);
  const footprint=[[-.88,-.11],[.88,-.11],[.88,.11],[-.88,.11]].map(([x,z])=>{
    const v=new THREE.Vector3(x,0,z).applyMatrix4(p.frame.matrix);
    return [v.x,v.z];
  });
  layout.obstacles.push({id:'street-bicycle',footprint});
}

function addStreetlights(layout,p){
  const {orient,rod,curve,box,sphere}=p;
  const poles=[[-26.5,26.7],[-2.2,21.8],[16.9,26.8],[32.6,30.5]];
  orient(0,0,0);
  for(const [i,[x,z]] of poles.entries()){
    rod([x,0,z],[x,7.64,z],.086,0x85817c,true);
    rod([x,.011,z],[x,1.24,z],.102,0xd1cdbb,true);
    rod([x,6.17,z],[x,7.36,z-1.42],.031,0x544e41);
    rod([x,7.36,z-1.42],[x,7.36,z-1.74],.031,0x544e41);
    sphere(x,7.36,z-1.85,.18,.092,.37,0x57524b);
    sphere(x,7.31,z-1.85,.16,.069,.32,0xcac0a4);
    box(x,7.28,z,.07,.092,.89,0x524a42);
    for(const offset of [-.34,.34]){
      rod([x,7.28,z+offset],[x,7.46,z+offset],.043,0x827960);
      if(i) curve([poles[i-1][0],7.45,poles[i-1][1]+offset],[x,7.45,z+offset],.74+offset*.17,.013,0x343233);
    }
    layout.circles.push({id:'light-'+i,x,z,radius:.095});
  }
}

function addApartments(world,layout,p,random){
  const {scene} = world;
  const {box,rod,sign,orient,curve}=p;
  const building=layout.buildings.find(b=>b.id==='house-14');
  const corner=resolveFacadeAnchor(layout,{buildingId:building.id,edgeIndex:10,alongM:.95,offsetM:.12});
  orient(corner.x,corner.z,corner.yaw);
  const address=enamel('14');
  sign(0,4.35,0,.92,.78,address);
  const news = board(random);
  for(const entry of layout.entrances.filter(e=>e.buildingId===building.id)){
    const {x,z,yaw}=resolveFacadeAnchor(layout,entry);
    orient(x,z,yaw);
    const left=-entry.widthM/2;
    box(-left+.71,1.65,.04,.86,.92,.066,0x423e35);
    sign(-left+.71,1.65,.076,.8,.85,news);
    box(left-.33,1.48,.076,.16,.32,.11,0x495057);
    for(let j=0;j<4;j++)for(let k=0;k<3;k++) {
      box(left-.364+k*.035,1.47-.029*j,.14,.021,.015,.017,0xbbbdbb);
    }
    const plaque=label(384,128,ctx=>{
      ctx.fillStyle='#1e424a'; ctx.fillRect(0,0,384,128);
      ctx.fillStyle='#e4e6d9'; ctx.font='bold 41px Arial';
      ctx.textAlign='center'; ctx.fillText('ПОДЪЕЗД '+entry.number,192,81);
      ctx.strokeStyle='#e4e6d9'; ctx.lineWidth=6; ctx.strokeRect(9,9,366,110);
    });
    sign(0,2.42,.175,.55,.18,plaque);
    // Faded paint on the steel door, threshold, lintel and shelter.
    for(const side of [-1,1]){
      const sx=(entry.widthM/2+.24)*side;
      rod([sx,2.53,.1],[sx,2.86,1.19],.026,0x344c4e);
      box(sx,2.50,.086,.084,.19,.065,0x445652);
    }
    box(0,2.885,.65,.41,.057,.21,0xeee4c6);
    box(0,2.94,1.42,entry.widthM+1.23,.155,.05,0x4d786e);
    if(entry.number===5) {
      sign(1.08,4.16,.058,1.12,.93,address);
      curve([-1.1,3.14,.2],[-2.65,4.41,.2],.47,.014,0x3c3934);
    }
  }
  const pitch=building.heightM/building.floors;
  for(const section of building.facadeProject.reliefSections) {
    for(const alongM of section.centersM){
      const a=resolveFacadeAnchor(layout,{buildingId:building.id,edgeIndex:section.edgeIndex,alongM,offsetM:1.25});
      orient(a.x,a.z,a.yaw);
      // Narrow drainpipes, bands, shoes and a dark rust seam on balcony edges.
      for(const side of [-1,1]){
        const edge=side*2.83;
        rod([edge,.4,.14],[edge,building.heightM,.14],.067,0x918679,true);
        rod([edge,.4,.14],[edge,.22,.38],.073,0x675341,true);
        for(let j=0;j<building.floors;j++){
          const base=.45+j*pitch;
          rod([edge,base+.14,.14],[edge,base+.19,.14],.078,0x534b44);
          const mint = random()<.31;
          box(5.58*side,base+.38,-.095,5.08,.67,.06,mint ? 0x85a69f:0xbeb9a8);
          box(5.58*side,base+.75,-.05,5.15,.064,.125,0x837d6d);
          if(j===0) {
            for(let s=0;s<3;s++)box(5.58*side,base+1.07+s*.48,-.104,5,.026,.025,0x3a4445);
            for(let k=-15;k<=15;k++)box(5.58*side+k*.16,base+1.54,-.098,.023,1.49,.023,0x3d4748);
          } else if (random()<.33) {
            // Alternating cloth and striped towels hung from balcony clotheslines.
            for(const end of [-1,1]) rod([5.58*side+end*2,base+1.07,-.1],[5.58*side+end*2,base+1.48,.59],.021,0x4c4940);
            curve([5.58*side-2,base+1.48,.59],[5.58*side+2,base+1.48,.59],.11,.009,0x524f41);
            for(let k=0;k<4;k++){
              const h=.55+random()*.47,x=5.58*side-1.42+k*.89;
              const y=base+1.39+.05*Math.abs(k-1.5)-h*.5;
              const color=[0xe7d9b8,0xc58263,0x76a3b4,0xe6e1d6,0x947f96][Math.floor(random()*5)];
              for(let fold=0;fold<6;fold++)box(x+(fold-2.5)*.113,y,.60,.12,h,.018,color,-.08,(fold%2?1:-1)*.31);
              if(k===1||k===3) box(x,y-.19,.65,.69,.07,.02,0xece7db);
            }
          }
        }
      }
      for(const offset of [-1.4,1.4]){
        if(section.entrances&&offset<0)continue;
        for(const y of [1.4,2.06,2.68])box(offset,y,.19,1.51,.028,.03,0x353b3a);
        for(let k=-4;k<=4;k++)box(offset+k*.16,2.05,.20,.027,1.44,.023,0x344345);
      }
      // VHF aerials are visible from the opposite side of the drive.
      if(random()<.66){
        const roof=building.heightM;
        rod([0,roof,-.2],[0,roof+3.1,-.2],.027,0x56514c);
        box(0,roof+3,-.24,2.3,.032,.036,0x736c60);
        for(let i=0;i<9;i++) box(i*.24-1,roof+3,-.24,.027,.02,1.36-i*.093,0x615849);
      }
    }
  }
  const matrix=new THREE.Matrix4(),tint=new THREE.Color();
  scene.traverse(mesh=>{
    if(!mesh.name.startsWith('house14-relief-') || !mesh.isInstancedMesh)return;
    const window = /glass|glazing|stair/.test(mesh.name);
    const wall = mesh.name.includes('brick');
    if(!window&&!wall)return;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      const n = Math.floor(matrix.elements[13]/pitch);
      tint.setHex(window ? [0xeed4b9,0xc8d4db,0xdedbc8,0xafa998,0xece8dc][(i%5+n)%5] : 0xe9e3da);
      tint.multiplyScalar(window ? .57+random()*.59 : .85+random()*.23);
      mesh.setColorAt(i,tint);
    }
    if(window) mesh.material.reflectivity=.17;
  });
}

export function dressStreet(world,layout,coarse){
  let seed=3814;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  addGarden(world.scene,layout,world.materials,coarse);
  const p = partsFor(world.scene,coarse);
  addApartments(world,layout,p,random);
  addBicycle(layout,p);
  addStreetlights(layout,p);
  world.scene.userData.streetLamps=layout.circles.filter(c=>/^light-\d+$/.test(c.id)).map(c=>new THREE.Vector3(c.x,7.23,c.z-1.85));
  parkCars(world,layout,p);
  p.bake();
  weatherSurfaces(world,layout,random);
}
