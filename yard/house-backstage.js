import * as THREE from './vendor/three.module.js';
import {entryPulseShader} from './entry-pulse.js';

// Survey coordinates are shared by the physical footprint, its service galleries
// and the courtyard beyond the open inspection panels.
function galleryGeometry(house) {
  const ring = house.footprint;
  const floors = house.floors || Math.max(1,Math.round(house.heightM / 2.8));
  const storey = house.heightM / floors;
  const positions = [], uvs = [], kinds = [], outlines = [];
  function face(vertices, coords, kind, perimeter) {
    const order = vertices.length === 3 ? [0,1,2] : [0,1,2,0,2,3];
    const boundary=(a,b)=>perimeter ? perimeter(a,b) : Math.abs(a-b)===1 || Math.abs(a-b)===vertices.length-1;
    for (let t=0;t<order.length;t+=3) {
      const [a,b,c]=order.slice(t,t+3), edges=[boundary(b,c),boundary(c,a),boundary(a,b)];
      for (let k=0;k<3;k++) {
        const i=order[t+k];
        positions.push(...vertices[i]); uvs.push(...coords[i]); kinds.push(kind);
        for (let e=0;e<3;e++) outlines.push(!edges[e] || k===e ? 1 : 0);
      }
    }
  }

  const origin = ring[0];
  // Orient the gantries along the original facade rather than the world axes.
  let ux=1, uz=0, longest=0;
  for (let i=0;i<ring.length;i++) {
    const a=ring[i], b=ring[(i+1)%ring.length], dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
    if (length>longest) { longest=length; ux=dx/length; uz=dz/length; }
  }
  const local = ring.map(([x,z]) => [(x-origin[0])*ux+(z-origin[1])*uz, -(x-origin[0])*uz+(z-origin[1])*ux]);
  const world = (u,h,v) => [origin[0]+ux*u-uz*v, h, origin[1]+uz*u+ux*v];
  const contour = ring.map(([x,z])=>new THREE.Vector2(x,z));
  const triangles = THREE.ShapeUtils.triangulateShape(contour,[]);
  for(let f=0;f<=floors;f++) {
    const y=f === 0 ? .085 : f*storey-.045;
    for(const tri of triangles) {
      const perimeter=(a,b)=>Math.abs(tri[a]-tri[b])===1 || Math.abs(tri[a]-tri[b])===ring.length-1;
      face(tri.map(i=>[ring[i][0],y,ring[i][1]]),tri.map(i=>local[i]),0,perimeter);
    }
  }
  for(let i=0;i<ring.length;i++) {
    const a=ring[i], b=ring[(i+1)%ring.length], span=Math.hypot(a[0]-b[0],a[1]-b[1]);
    face([[a[0],0,a[1]],[b[0],0,b[1]],[b[0],house.heightM,b[1]],[a[0],house.heightM,a[1]]],
      [[0,0],[span,0],[span,house.heightM],[0,house.heightM]],1);
  }
  // Intersect each row with the *polygon*. A concave tower can contain several
  // disjoint spans on a row; never bridge the open courtyard between them.
  const along=local.map(([u])=>u), begin=Math.min(...along), end=Math.max(...along);
  function girder(u,v1,v2,y1,y2,topOffset=0) {
    const corners=[[u-.09,v1],[u+.09,v1],[u+.09,v2],[u-.09,v2]];
    for(let j=0;j<4;j++) {
      const [a,b]=corners[j], [c,d]=corners[(j+1)%4];
      face([world(a,y1,b),world(c,y1,d),world(c,y2,d+topOffset),world(a,y2,b+topOffset)],
        [[b,y1],[d,y1],[d+topOffset,y2],[b+topOffset,y2]],2);
    }
    face(corners.map(([a,b])=>world(a,y1,b)),corners,2);
  }
  for(let u=begin+2.73;u<end-.45;u+=5.4) {
    const cuts=[];
    for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const a=local[j], b=local[i];
      if ((a[0]>u)!==(b[0]>u)) cuts.push(a[1]+(u-a[0])*(b[1]-a[1])/(b[0]-a[0]));
    }
    cuts.sort((a,b)=>a-b);
    for(let i=0;i+1<cuts.length;i+=2) {
      const span=cuts[i+1]-cuts[i];
      if (span<3) continue;
      const inset=Math.min(1.5,span*.22), left=cuts[i]+inset, right=cuts[i+1]-inset;
      for(let f=0;f<floors;f++) {
        const base=f*storey, top=base+storey-.29;
        const bevel=Math.min((right-left)*.21,storey*.27);
        girder(u,left,left+.14,base+.07,top-bevel);
        girder(u,right-.14,right,base+.07,top-bevel);
        girder(u,left,left+.14,top-bevel,top,bevel);
        girder(u,right-.14,right,top-bevel,top,-bevel);
        girder(u,left,right,top-.1,top+.07);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setAttribute('surfaceKind',new THREE.Float32BufferAttribute(kinds,1));
  geo.setAttribute('edgeBary',new THREE.Uint8BufferAttribute(outlines,3));
  return geo;
}

export function createHouseBackstage(house, clock, entryPulse, entryDraw={value:1}) {
  const fade={value:0};
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,forceSinglePass:true,
    uniforms:{fade,seconds:clock,entryPulse,entryDraw,detail:{value:5},
      pendants:{value:[new THREE.Vector4(0,0,0,0),new THREE.Vector4(0,0,0,0)]},lampAngle:{value:new THREE.Vector2()},
      storey:{value:house.heightM/(house.floors || Math.max(1,Math.round(house.heightM/2.8)))}},
    vertexShader:`
      attribute float surfaceKind; attribute vec3 edgeBary;
      varying float surface; varying vec2 metres; varying vec3 world, perimeter;
      void main() {
        surface=surfaceKind; metres=uv; perimeter=edgeBary; world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float surface; varying vec2 metres; varying vec3 world, perimeter;
      uniform float fade,seconds,storey,entryDraw,detail;
      uniform vec4 pendants[2];
      uniform vec2 lampAngle;
      ${entryPulseShader}
      float stripe(float x,float period,float width) {
        float d=abs(fract(x/period+.5)-.5)*period;
        float footprint=fwidth(x);
        return (1.-smoothstep(0.,width+max(.025,footprint),d))*min(1.,period/max(.001,footprint*4.));
      }
      vec3 lamplight(vec3 normal,vec3 reflection,vec4 lamp,float gloss,float angle) {
        vec3 delta=lamp.xyz-world;
        float dist2=max(.02,dot(delta,delta));
        float incidence=abs(dot(normal,delta))*inversesqrt(dist2);
        float along=dot(delta,reflection);
        float miss=max(0.,dist2-along*along);
        // The soft image of the lamp opens out on the brushed panels. All
        // distances are in metres, so it travels in perspective as one walks.
        float spread=.045+.025*dist2;
        float spec=spread/(spread+miss);
        spec*=spec*step(0.,along)*gloss;
        float irradiance=incidence/(1.+.64*dist2);
        vec3 color=vec3(.39,.19,.076)*irradiance+vec3(.92,.56,.25)*spec;
        if(detail>5. && surface<.5 && delta.y>.18 && dist2<16.){
          vec2 floorRay=-delta.xz/max(.38,delta.y);
          float radius=length(floorRay);
          float azimuth=atan(floorRay.y,floorRay.x+.00001)-angle;
          float scallop=.56+.13*cos(7.*azimuth+radius*2.8);
          float offset=radius-scallop;
          float caustic=1./(1.+150.*offset*offset);
          vec3 enamel=mix(vec3(.10,.29,.26),vec3(.48,.25,.082),.5+.5*sin(7.*azimuth+1.4));
          color+=enamel*caustic/(1.+dist2);
        }
        return lamp.w*color;
      }
      void main() {
        vec3 eye=normalize(cameraPosition-world);
        vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
        normal=faceforward(normal,-eye,normal);
        vec3 reflected=reflect(-eye,normal);
        float grazing=1.-abs(dot(eye,normal));
        float bounce=.5+.5*cos(metres.x*.42+metres.y*.27);
        vec3 ink=mix(vec3(.012,.023,.042),vec3(.025,.055,.061),bounce);
        float route=0., apertureRim=0.;
        if(surface<.5){
          vec2 tile=metres/2.7, cell=floor(tile);
          vec2 uv=fract(tile);
          if(mod(cell.x+cell.y,2.)>.5) uv.x=1.-uv.x;
          float diagonal=uv.x-uv.y;
          float aa=max(.001,max(fwidth(tile.x),fwidth(tile.y)));
          float resolved=1.-smoothstep(.04,.30,aa);
          float facet=smoothstep(-aa,aa,diagonal);
          vec3 panel=mix(vec3(.011,.026,.031),vec3(.034,.024,.044),facet);
          ink=mix(ink,panel,resolved*.90);
          // Shallow opposing bevels split reflections even on coplanar floor tiles.
          reflected.xz+=vec2(.048,-.034)*(facet-.5);
          float joints=max(stripe(metres.x,2.7,.012),stripe(metres.y,2.7,.012));
          float seam=(1.-smoothstep(.004,.010+aa,abs(diagonal)))*resolved;
          ink+=vec3(.14,.096,.042)*joints+vec3(.034,.07,.092)*seam;
          route=stripe(metres.y,5.4,.060);
          if(detail>3.){
            float rail=stripe(metres.x,5.4,.075);
            float shoulder=stripe(metres.x+.12,5.4,.015);
            ink+=vec3(.18,.36,.33)*rail+vec3(.22,.12,.053)*shoulder;
          }
        }else if(surface<1.5){
          vec2 panel=vec2(fract(metres.x/3.6)-.5,fract(metres.y/storey)-.54);
          vec2 rim=abs(panel)-vec2(.30,.215);
          float opening=max(max(rim.x,rim.y),(rim.x+rim.y+.072)*.7071);
          if(opening<0.) discard;
          if(entryDraw<1.) apertureRim=1.-smoothstep(0.,max(.008,1.4*fwidth(opening)),opening);
          float bevel=1.-smoothstep(.004,.050,opening);
          float lip=1.-smoothstep(.004,.018,abs(opening-.033));
          ink+=mix(vec3(.042,.23,.21),vec3(.22,.115,.084),step(rim.x,rim.y))*bevel;
          ink+=vec3(.39,.25,.13)*lip+vec3(.008,.010,.012)*stripe(metres.y,.38,.022);
          route=stripe(metres.y-.33,storey,.11);
        }else{
          float plane=abs(normal.y);
          ink=mix(vec3(.022,.082,.083),vec3(.20,.114,.071),plane);
          route=.22+.58*max(stripe(world.y-.36,storey,.16),stripe(metres.x,2.7,.15));
        }
        float strip=dot(reflected,normalize(vec3(.39,.68,-.58)));
        float ribbon=1./(1.+75.*(strip-.17)*(strip-.17));
        ink+=vec3(.055,.105,.106)*ribbon*(.25+.75*grazing);
        if(pendants[0].w>.001) ink+=lamplight(normal,reflected,pendants[0],surface<.5 ? .92 : .39,lampAngle.x);
        if(detail>3. && pendants[1].w>.001) ink+=lamplight(normal,reflected,pendants[1],.46,lampAngle.y);
        if(detail>6.){
          float brushed=.5+.5*cos(metres.y*46.+.4*sin(metres.x*4.4));
          ink+=vec3(.029,.023,.014)*brushed*ribbon*(1.-smoothstep(.03,.16,fwidth(metres.y)));
        }
        float phase=(world.x*.68+world.z*.44+world.y*.9)/13.-seconds*.10;
        float packet=.5+.5*cos(6.2831853*phase);
        vec3 glow=mix(vec3(.031,.084,.095),vec3(.116,.092,.142),packet);
        ink+=route*glow;
        float behind;
        float wave=entryWave(world,behind);
        vec3 sheen=mix(vec3(.062,.108,.115),vec3(.112,.079,.134),smoothstep(1.,15.,behind));
        ink+=sheen*wave*(.62+.38*route);
        float alpha=fade;
        if(entryDraw<1.){
          // Real polygon edges only. Internal quad and floor diagonals carry
          // constant barycentric components and never enter the outline.
          vec3 px=perimeter/max(fwidth(perimeter),vec3(.00001));
          float edge=1.-smoothstep(.20,1.65,min(min(px.x,px.y),px.z));
          float distanceM=distance(world,entryPulse.xyz);
          float reach=distanceM/(distanceM+8.);
          float start=max(0.,.44*reach-.13)+(surface<.5 ? .00 : surface<1.5 ? .05 : .10);
          float outline=edge*smoothstep(start,start+.055,entryDraw);
          outline=max(outline,apertureRim*smoothstep(start+.09,start+.145,entryDraw));
          float fill=smoothstep(.48+.15*reach,.83+.15*reach,entryDraw);
          float head=1.-smoothstep(start+.05,start+.17,entryDraw);
          vec3 chalk=mix(vec3(.21,.32,.34),vec3(.37,.29,.22),step(1.5,surface));
          ink=mix(ink,chalk*(1.+.35*head),outline*(1.-fill));
          alpha*=fill+(1.-fill)*outline;
          if(alpha<.002) discard;
        }
        gl_FragColor=vec4(ink,alpha);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(galleryGeometry(house),material);
  mesh.name='backstage-'+house.id;
  // Lay down the gallery and its depth before translucent sections and the orb.
  mesh.renderOrder=-2;
  mesh.visible=false;
  mesh.userData.bakedShadowCaster=false;
  mesh.userData.bakedShadowReceiver=false;
  mesh.userData.digitalProxy=true;
  return mesh;
}
