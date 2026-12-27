import * as THREE from './vendor/three.module.js';

// Render the actual block from below street level. A wet patch can show
// a roof, a lamp or the sky even when it is outside the player's viewport.
export function createRainMirror(renderer,world,camera,coarse) {
  const {scene,materials}=world;
  const asphalt=materials.asphalt();
  const surface=.022;
  const reflected=new THREE.PerspectiveCamera();
  const map=new THREE.WebGLRenderTarget(1,1,{
    type:renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true,
  });
  const matrix=new THREE.Matrix4();
  const clock={value:0};
  const atlas={value:map.texture}, vp={value:matrix};
  const lamp={value:scene.userData.streetLamps[1]};
  const windowLights={value:[0,1].map(i=>scene.userData.litWindows?.[i] || lamp.value)};
  const previous=asphalt.onBeforeCompile;
  asphalt.onBeforeCompile=function(shader,gl) {
    previous.call(this,shader,gl);
    Object.assign(shader.uniforms,{rainFrame:atlas,rainView:vp,rainSeconds:clock,lamppost:lamp,windows:windowLights});
    shader.vertexShader = 'varying vec3 streetCoord;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      vec4 roadPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        roadPoint=instanceMatrix*roadPoint;
      #endif
      streetCoord=(modelMatrix*roadPoint).xyz;`);
    shader.fragmentShader=`
      varying vec3 streetCoord;
      uniform mat4 rainView;
      uniform sampler2D rainFrame;
      uniform vec3 lamppost, windows[2];
      uniform float rainSeconds;
      float grain(vec2 p) {
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float pebble(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
          mix(grain(i+vec2(0.,1.)),grain(i+vec2(1.)),f.x),f.y);
      }
      // Individual droplets expand, then die before reaching a cell edge.
      vec2 ringWave(vec2 p){
        vec2 cell=floor(p);
        float rnd=grain(cell);
        float age=fract(.41*rainSeconds+rnd*7.);
        vec2 d=fract(p)-.5-.36*(vec2(grain(cell+2.),rnd)-.5);
        float r=length(d);
        float offset=r-age*.51;
        float ring=cos(113.*offset)*exp(-441.*offset*offset);
        return d/max(.001,r)*ring*(1.-smoothstep(.06,.68,age))*(1.-smoothstep(.25,.32,r));
      }
      vec3 wetRoad(vec3 roadLight,vec3 wear){
        vec2 p=streetCoord.xz;
        vec3 toEye=cameraPosition-streetCoord;
        float distanceToEye=length(toEye);
        if(distanceToEye>74.)return roadLight;
        float slope=clamp(toEye.y/distanceToEye,0.,1.);
        float coarseBed=.51*pebble(.73*p)+.31*pebble(1.85*p+13.)+.18*pebble(p*6.8);
        float grit=pebble(p*38.)-.5;
        float basin=coarseBed+.14*grit-.085*wear.r;
        float depth=smoothstep(.285,.475,basin);
        float rainTime=rainSeconds*.13;
        float run=pebble(p*vec2(31.,3.8)+vec2(0.,rainTime));
        float bend=pebble(p*vec2(8.,4.1)+vec2(rainTime,0.));
        vec2 ring=ringWave(p*.92)+.62*ringWave(p*1.65+11.);
        vec2 drift=vec2(bend-.5,run-.5)*vec2(.005,.011)+grit*vec2(.003,.011);
        drift*=mix(4.5,.42,depth);
        drift+=ring*vec2(.017,.046);
        vec4 projected=rainView*vec4(streetCoord,1.);
        vec2 at=.5+.5*projected.xy/max(.01,projected.w)+drift;
        float fade=1.-smoothstep(.44,.50,max(abs(at.x-.5),abs(at.y-.5)));
        float blur=mix(3.2,.08,depth)+.22*run;
        vec3 reflectedLight=textureLod(rainFrame,at,blur).rgb;
        reflectedLight=mix(vec3(.006,.026,.057),reflectedLight,fade);
        vec3 sky=vec3(.01,.119,.172);
        vec3 reflection=reflectedLight*(.72+.35*run)+sky*(.035+.33*depth);
        float fresnel=.18+.69*pow(1.-slope,3.);
        vec3 result=roadLight*(1.-depth*.59)+reflection*fresnel*mix(.19,1.,depth);
        // Long, broken specular streak on the rougher film around the puddles.
        vec3 L=lamppost-cameraPosition;
        vec2 toward=normalize(L.xz+vec2(.0001));
        vec2 q=streetCoord.xz-cameraPosition.xz;
        float along=dot(q,toward);
        float across=abs(dot(q,vec2(-toward.y,toward.x))+.33*grit+.18*(run-.5));
        float spot=smoothstep(0.,2.6,along)*(1.-smoothstep(.48,1.,along/length(L.xz)));
        float shine=exp(-across*4.8)*spot*pow(max(0.,.26+run*.64+grit*.72),4.);
        result+=vec3(3.5,.74,.075)*shine*(.16+1.17*depth)*smoothstep(.26,.64,coarseBed);
        // Long, intermittent glints from the two lit flats above the entrance.
        for(int i=0;i<2;i++){
          vec2 target=windows[i].xz-cameraPosition.xz;
          vec2 axis=normalize(target+vec2(.0001));
          float d=dot(q,axis);
          float path=abs(dot(q,vec2(-axis.y,axis.x))+.23*grit+.18*(run-.5));
          float shape=1.-smoothstep(.2,.52,d/max(1.,length(target)));
          float glint=pow(max(0.,.26+.54*run+grit*.74),4.)*(.46+depth);
          float sector=1.-smoothstep(.012,.042,path/max(.5,d));
          result+=vec3(2.42,.51,.055)*glint*shape*sector*smoothstep(0.,2.,d)*smoothstep(.31,.67,coarseBed);
        }
        return mix(result,roadLight,smoothstep(48.,74.,distanceToEye));
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=wetRoad(outgoingLight,wear);
      #include <opaque_fragment>`);
  };
  asphalt.customProgramCacheKey=()=> 'evening-aggregate-v1';
  let last=-Infinity, dirty=true;
  return {
    resize() {
      const {width,height}=renderer.domElement;
      const ratio=Math.min(coarse ? .54 : .64,1100/width);
      map.setSize(Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio)));
      dirty=true;
    },
    render(time,active) {
      clock.value=time;
      // The animation clock can be frozen while textures are still arriving.
      const now=performance.now();
      const interval=active ? (coarse ? 66 : 30) : (coarse ? 420 : 190);
      if(!dirty && now-last<interval)return;
      if(!dirty&&camera.rotation.x>THREE.MathUtils.degToRad(camera.fov*.55))return;
      dirty=false;last=now;
      reflected.position.copy(camera.position);
      reflected.position.y=surface*2-camera.position.y;
      reflected.rotation.set(Math.max(.18,-camera.rotation.x),camera.rotation.y,0,'YXZ');
      reflected.aspect=camera.aspect;
      reflected.fov=Math.min(115,camera.fov+10);
      reflected.near=.1;reflected.far=camera.far;
      reflected.updateProjectionMatrix();
      reflected.updateMatrixWorld();
      matrix.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
      const oldTarget=renderer.getRenderTarget();
      asphalt.visible=false;
      try{
        renderer.setRenderTarget(map);
        renderer.render(scene,reflected);
      }finally{
        renderer.setRenderTarget(oldTarget);
        asphalt.visible=true;
      }
    },
    dispose(){map.dispose()}
  };
}
