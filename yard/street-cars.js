import * as THREE from './vendor/three.module.js';

// A period saloon, modelled in metres along local +X. The arched cutouts are
// part of the fender profile so the tyres don't intersect the exterior paint.
function bodyShell(){
  const outline=new THREE.Shape();
  outline.moveTo(-2.01,.31);
  outline.lineTo(-1.61,.3);
  outline.absarc(-1.25,.3,.36,Math.PI,0,true);
  outline.lineTo(.89,.3);
  outline.absarc(1.25,.3,.36,Math.PI,0,true);
  outline.lineTo(1.98,.3);
  outline.lineTo(2.07,.42);
  outline.lineTo(2.07,.76);
  outline.lineTo(2.02,.81);
  outline.lineTo(1.07,.89);
  outline.lineTo(-1.34,.91);
  outline.lineTo(-2.03,.86);
  outline.closePath();
  const geometry=new THREE.ExtrudeGeometry(outline,{depth:1.55,bevelSize:.024,bevelThickness:.028,bevelSegments:3,curveSegments:12});
  return geometry.translate(0,0,-.775);
}

function glassGeometry(){
  const corners=[[-1.28,.88,.764],[1.08,.88,.764],[.48,1.377,.625],[-.89,1.377,.625]];
  const geometry=new THREE.BufferGeometry();
  const faces=[];
  for(const s of [-1,1]) for(const [x,y,z] of corners)faces.push(x,y,z*s);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));
  geometry.setIndex([0,2,1,0,3,2,4,5,6,4,6,7, 1,2,6,1,6,5, 0,4,7,0,7,3]);
  const flat=geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function details(){
  const c=document.createElement('canvas');
  c.width=512;
  c.height=128;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#efe8d7';
  ctx.fillRect(0,0,512,128);
  ctx.fillStyle='#203036';
  ctx.font='bold 118px Arial';
  ctx.textAlign='center';
  ctx.fillText('Р 014 АУ',256,105,467);
  ctx.strokeStyle='#282725';
  ctx.lineWidth=7;
  ctx.strokeRect(4,4,504,120);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  const plate=new THREE.MeshLambertMaterial({map});
  const texture=document.createElement('canvas');
  texture.width=512;
  texture.height=256;
  const ink=texture.getContext('2d');
  ink.fillStyle='#000';
  ink.filter='blur(19px)';
  ink.fillRect(57,49,398,158);
  const shade=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(texture),transparent:true,opacity:.98,depthWrite:false});
  return {plate,shade};
}

function wheels(p,x,s){
  const z=s*.745;
  p.tyre(x,.338,z);
  const disk=(r,w,y,color)=>p.rod([x,.338,z+s*y],[x,.338,z+s*(y+w)],r,color,true);
  disk(.203,.089,-.038,0x15181b);
  disk(.177,.024,.044,0xb4afa0);
  disk(.156,.009,.067,0x777b79);
  disk(.094,.026,.067,0xbfc4c1);
  disk(.042,.015,.092,0x554f4b);
  for(let i=0;i<10;i++){
    const a=2*Math.PI*i/10;
    p.sphere(x+Math.cos(a)*.126,.338+Math.sin(a)*.126,z+s*.075,.019,.019,.008,0x252527);
  }
  for(let i=0;i<4;i++){
    const a=Math.PI*i/2;
    p.sphere(x+Math.cos(a)*.065,.338+Math.sin(a)*.065,z+s*.094,.013,.013,.011,0x595852);
  }
}

export function parkCars({scene,materials},layout,p){
  const shell=bodyShell(),glass=glassGeometry();
  const trim=details();
  const chrome=0xb9c0bd, rubber=0x202428,lights=0xd9d5bd;
  const reflections=materials.window().envMap;
  const windows=new THREE.MeshPhongMaterial({
    color:0x18202a,specular:0x61747d,shininess:67,envMap:reflections,
    reflectivity:.16,combine:THREE.MixOperation,side:THREE.DoubleSide,
    transparent:true,opacity:.55,depthWrite:false,
  });
  const vehicles=[
    [-11.8,20.36,1.04,0x86372b],
    [-29.2,32.4,.53+Math.PI,0x547378],
    [-40.1,70,1.55,0xd1c59c],
    [20,11.3,.57,0x536e5e],
  ];
  for (const [i,[x,z,yaw,paint]] of vehicles.entries()) {
    const {box,rod,sphere}=p;
    p.orient(x,z,yaw);
    const group=new THREE.Group();
    group.name='street-saloon-'+i;
    group.position.set(x,.023,z);
    group.rotation.y=yaw;
    const enamel = new THREE.MeshPhongMaterial({
      color:paint,specular:0x857868,shininess:34,envMap:reflections,reflectivity:.064,combine:THREE.MixOperation,
    });
    group.add(new THREE.Mesh(shell,enamel),new THREE.Mesh(glass,windows));
    const shade=new THREE.Mesh(new THREE.PlaneGeometry(5.78,3.57),trim.shade);
    shade.rotation.x=-Math.PI/2;
    shade.position.y=.014;
    group.add(shade);
    scene.add(group);
    const points=[[-2.15,0,-.84],[2.15,0,-.84],[2.15,0,.84],[-2.15,0,.84]];
    layout.obstacles.push({id:group.name,footprint:points.map(v=>{
      const at=new THREE.Vector3(...v).applyMatrix4(p.frame.matrix);
      return [at.x,at.z];
    })});
    box(0,.39,0,3.91,.163,1.31,rubber);
    box(-.21,1.423,0,1.44,.079,1.29,paint);
    box(0,.925,0,2.1,.035,1.44,0x262724);
    box(-.17,1.387,0,1.26,.051,1.23,rubber);
    box(.49,1.34,0,.065,.09,.21,rubber);
    box(-.83,1.018,0,.18,.27,1.28,0x473d35,0,0,.31);
    box(.754,.974,0,.31,.105,1.26,0x2d2926);
    sphere(.645,1.034,.41,.136,.07,.131,0x202021);
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(.164,.015,8,24),new THREE.MeshLambertMaterial({color:0x151312}));
    wheel.position.set(.56,1.005,.4);
    wheel.rotation.y=Math.PI/2;
    wheel.rotation.x=-.48;
    group.add(wheel);
    box(2.101,.698,0,.019,.247,.86,rubber);
    for(let j=0;j<7;j++)box(2.116,.602+.032*j,0,.018,.009,.82,0x737574);
    box(2.13,.685,0,.016,.093,.076,chrome);
    box(-2.072,.70,0,.045,.179,.49,0xddd8c6);
    box(2.145,.462,0,.043,.125,.51,rubber);
    for(const s of [-1,1]) {
      const plate=new THREE.Mesh(new THREE.PlaneGeometry(.498,.12),trim.plate);
      plate.position.set(s===1?2.176:-2.102,s===1?.44:.68,0);
      plate.rotation.y=s*Math.PI/2;
      group.add(plate);
      box(-.067,1.009,s*.374,.116,.34,.49,0x463d39,0,0,.16);
      sphere(-.099,1.207,s*.374,.068,.092,.153,0x312c29);
      wheels(p,-1.25,s);
      wheels(p,1.25,s);
      box(2.071*s,.461,0,.142,.144,1.664,rubber);
      box(2.095*s,.506,0,.111,.032,1.656,chrome);
      box(1.894*s,.458,s*.813,.49,.136,.05,rubber);
      box(2.103,.69,.586*s,.048,.204,.279,rubber);
      box(2.13,.69,.586*s,.022,.171,.249,lights);
      for(let j=0;j<12;j++)box(2.143,.69,(.478+j*.02)*s,.007,.16,.006,0xa3a59b);
      box(2.103,.69,.748*s,.047,.193,.058,0xf59335);
      box(1.875,.728,.812*s,.087,.037,.018,0xf59534);
      box(-2.076,.707,.55*s,.044,.185,.411,0x871b13);
      box(-2.099,.743,.695*s,.018,.107,.116,0xcd7620);
      box(.004,.73,s*.814,3.95,.024,.032,rubber);
      box(-.029,.915,s*.779,2.4,.034,.033,chrome);
      box(-.207,1.423,s*.646,1.51,.026,.028,chrome);
      for(const [x0,x1] of [[-1.28,-.89],[-.18,-.18],[1.08,.48]]) {
        rod([x0,.89,s*.769],[x1,1.42,s*.635],.041,paint);
        box(x0*.91,.506,s*.811,.014,.366,.006,0x322d29);
      }
      for(const xpos of [-.99,-.056]) box(xpos,.814,s*.824,.171,.035,.034,chrome);
      rod([.77,.93,.761*s],[.77,.99,.916*s],.019,rubber);
      sphere(.77,1.025,.915*s,.049,.069,.096,rubber);
      rod([.995,.976,.552*s],[.997,.989,.552*s-.41*s],.012,rubber);
    }
    rod([-.92,.918,.78],[-.99,1.963,.78],.006,0x383633);
  }
}
