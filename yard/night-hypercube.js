import * as THREE from './vendor/three.module.js';
import { mapHouseSections } from './house-sections.js';

// A tesseract has sixteen corners, thirty-two edges and twenty-four squares.
// Each chamber has a fixed centre. The fourth coordinate rotates into view
// before the 4D perspective divide, then Three applies the walk camera.
export function createChamberLights(house,clock,beat) {
  const pos=[],w=[],origin=[],shapes=[],delta=[];
  const sites=mapHouseSections(house);
  for(const {x,z,sx,sz} of sites){
    function vertex(mask,u,v,kind){
      pos.push(mask&1 ? 1 : -1,mask&2 ? 1 : -1,mask&4 ? 1 : -1);
      w.push(mask&8 ? 1 : -1);
      origin.push(x,1.39,z);
      shapes.push(u,v,kind);
      delta.push(Math.min(1,sx,sz));
    }
    for(let i=0;i<16;i++){
      for(let a=1;a<16;a*=2)if(!(i&a)){
        for(let b=a*2;b<16;b*=2)if(!(i&b)){
          const axis=(a+b)*.17;
          vertex(i,0,0,axis);vertex(i|a,1,0,axis);vertex(i|a|b,1,1,axis);
          vertex(i,0,0,axis);vertex(i|a|b,1,1,axis);vertex(i|b,0,1,axis);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['fourth',w,1],['origin',origin,3],['faceCoord',shapes,3],['extent',delta,1]]){
    geo.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  }
  const mat=new THREE.ShaderMaterial({
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,forceSinglePass:true,
    side:THREE.DoubleSide,uniforms:{clock,beat,opacity:{value:0}},
    vertexShader:`
      attribute float fourth,extent;
      attribute vec3 origin,faceCoord;
      varying vec3 cell;
      varying float shade,fade;
      uniform float clock,beat,opacity;
      mat2 rotation(float theta) {
        float c=cos(theta),s=sin(theta);
        return mat2(c,s,-s,c);
      }
      void main(){
        vec4 p=vec4(position,fourth);
        float offset=origin.x*.136+origin.z*.081;
        float t=offset+clock*.33;
        p.xw=rotation(t)*p.xw;
        p.yw=rotation(t*.62+.4)*p.yw;
        p.zw=rotation(.34*t-.28)*p.zw;
        p.xz=rotation(t*.65)*p.xz;
        p.xy=rotation(-.22*t)*p.xy;
        // The entire rotated hypercube fits inside a 4D sphere of radius 2.
        vec3 world=origin+(.43+.035*beat)*extent*p.xyz*3.4/(3.4-p.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        cell=faceCoord;
        shade=.5+.24*p.w;
        float d=distance(cameraPosition,world);
        fade=opacity*smoothstep(.15,.83,d)*(1.-smoothstep(8.,22.,d));
      }`,
    fragmentShader:`
      uniform float clock,beat;
      varying vec3 cell;
      varying float shade,fade;
      void main(){
        vec2 d=min(cell.xy,1.-cell.xy)/max(fwidth(cell.xy),vec2(.0001));
        float line=exp(-1.6*min(d.x,d.y));
        float stud=exp(-.10*dot(d,d));
        float pulse=pow(.5+.5*cos(6.28318*(cell.x+cell.y+.2*cell.z-clock*.32)),18.);
        vec3 glass=mix(vec3(.028,.22,.85),vec3(.04,1.,1.),smoothstep(.2,.62,shade));
        glass=mix(glass,vec3(1.,.28,.116),smoothstep(.69,.94,shade));
        vec3 col=glass*(.012+(.35+.85*pulse+.26*beat)*line+.04*pulse);
        gl_FragColor=vec4((col+stud*vec3(.72,.93,1.))*(.4+shade)*fade,1.);
      }`
  });
  const crystals=new THREE.Mesh(geo,mat);
  crystals.name='projected-tesseracts';
  crystals.frustumCulled=false;
  crystals.renderOrder=5;
  return crystals;
}
