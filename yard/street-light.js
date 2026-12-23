import * as THREE from './vendor/three.module.js';

// Warm, low morning sun on the courtyard side. The block is static, so each
// light-space depth map survives until the walker leaves its central area.
const toSun = new THREE.Vector3(.92, .48, .17).normalize();

function addSky(scene) {
  const clouds = new THREE.TextureLoader().load(new URL('./assets/high-clouds.webp', import.meta.url).href);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(248,32,18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false,
    uniforms: { toSun:{value:toSun}, clouds:{value:clouds} },
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 toSun;
      uniform sampler2D clouds;
      void main(){
        vec3 ray = normalize(direction);
        float h = max(0.,ray.y);
        float glow = max(0.,dot(ray,toSun));
        vec2 uv = ray.xz/max(.01,abs(ray.x)+h+abs(ray.z));
        float cloud = texture2D(clouds,.5+.49*uv).r;
        vec3 horizon = vec3(.96,.78,.62);
        vec3 sky = mix(horizon,vec3(.11,.285,.505),1.-exp(-h * 4.9));
        sky = mix(sky,vec3(1.,.90,.84),cloud*smoothstep(.03,.24,h)*.84);
        sky += vec3(1.,.67,.33)*(pow(glow,6.)*.53 + pow(glow,56.)*.66 + pow(glow,360.)*2.7 + 7.*smoothstep(.99993,.99998,glow));
        gl_FragColor = vec4(sky,1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 500;
  scene.add(sky);
}

export function createLight({scene,sun}, renderer, coarse) {
  scene.fog = new THREE.Fog(0xf0d4b8,0,205);
  scene.userData.windowNight.value = .37;
  addSky(scene);
  for (const light of scene.children) {
    if (light.isAmbientLight) {
      light.color.setHex(0xf8e7d5);
      light.intensity = .35;
    } else if (light.isHemisphereLight) {
      light.color.setHex(0xb9d4ff);
      light.groundColor.setHex(0xae9681);
      light.intensity = 1.65;
    }
  }
  sun.color.setHex(0xffd998);
  sun.intensity = 3.65;
  scene.add(sun.target);
  const shadow = sun.shadow;
  const extent = coarse ? 36 : 49;
  Object.assign(shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:1,far:245});
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -.00012;
  shadow.normalBias = .037;
  const size = Math.min(renderer.capabilities.maxTextureSize,coarse ? 2048 : 4096);
  shadow.mapSize.set(size,size);
  sun.castShadow = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let sx = Infinity, sz = Infinity;

  function refresh(){
    scene.traverse(mesh=>{
      if(!mesh.isMesh || mesh.material.isShaderMaterial || mesh.material.transparent || mesh.name==='neighbour-courtyards') return;
      mesh.castShadow = !mesh.name.startsWith('lawn-') && !mesh.name.startsWith('road-') && mesh.name!=='perched-rock-pigeons';
      mesh.receiveShadow = true;
    });
    renderer.shadowMap.needsUpdate = true;
  }
  refresh();
  return {
    refresh,
    update({x,z}){
      if (Math.hypot(sx-x,sz-z)<extent*.44) return;
      sx = x; sz = z;
      sun.target.position.set(x,5,z);
      sun.position.copy(sun.target.position).addScaledVector(toSun,115);
      renderer.shadowMap.needsUpdate = true;
    }
  };
}

// A single colour/depth capture feeds horizon occlusion and highlight diffusion.
// Distances here are in metres, reconstructed from the perspective depth buffer.
export function createLens(renderer,camera,scene,coarse) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const capture = new THREE.WebGLRenderTarget(1,1,{
    type:hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthTexture:new THREE.DepthTexture(1,1),
    samples:coarse ? 0 : Math.min(4,renderer.capabilities.maxSamples),
  });
  const shader = new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      frame:{value:capture.texture}, depthMap:{value:capture.depthTexture},
      clip:{value:new THREE.Vector2(camera.near,camera.far)}, pixel:{value:new THREE.Vector2()},
      projection:{value:new THREE.Vector2()}, eyeWorld:{value:camera.matrixWorld},
    },
    defines:{ SAMPLES:coarse ? 8 : 16, RAY_STEPS:coarse ? 10 : 18 },
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D frame,depthMap;
      uniform vec2 clip, pixel, projection;
      uniform mat4 eyeWorld;
      float depthAt(vec2 uv) {
        float z = textureLod(depthMap,uv,0.).r;
        return clip.x*clip.y / (clip.y - z*(clip.y-clip.x));
      }
      vec3 viewPoint(vec2 uv) {
        return vec3((2.*uv-1.)*projection,-1.)*depthAt(uv);
      }
      float noise(vec2 p) {
        return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715))));
      }
      float indirect(vec3 p,float seed){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        if(-p.z>78.) return 1.;
        float radius=clamp(.17/(-p.z*projection.y*pixel.y),4.,42.);
        float ao=0.;
        vec2 dir=vec2(cos(seed*6.28),sin(seed*6.28));
        for(int i=0;i<SAMPLES;i++){
          float r=(float(i)+.5)/float(SAMPLES);
          vec3 sampleAt=viewPoint(coord+dir*pixel*(1.4+r*r*radius));
          vec3 v=sampleAt-p;
          float d=max(.001,length(v));
          ao+=max(0.,dot(v/d,n)-.07)*(1.-smoothstep(.08,.54,d));
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        return max(.34,1.-ao*(2.45/float(SAMPLES)));
      }
      float surfaceNoise(vec2 uv) {
        vec2 p=floor(uv);
        vec2 t=fract(uv);
        t=t*t*(3.-2.*t);
        return mix(mix(noise(p),noise(p+vec2(1.,0.)),t.x),
                   mix(noise(p+vec2(0.,1.)),noise(p+1.),t.x),t.y);
      }
      // Only the lowest asphalt hollows hold water. March the reflected ray
      // through this frame's depth, fading to sky light at the screen edges.
      vec3 puddles(vec3 p, vec3 color, float seed) {
        vec3 position=(eyeWorld*vec4(p,1.)).xyz;
        if(position.y>.031 || position.y<-.01 || p.z< -22.) return color;
        vec2 uv=position.xz;
        float ripple=surfaceNoise(uv*17.);
        float basin=.61*surfaceNoise(uv*.41)+.29*surfaceNoise(uv*1.52)+.1*ripple;
        float water=smoothstep(.607,.684,basin)*(1.-smoothstep(12.,20.,-p.z));
        water*=smoothstep(.004,.023,color.g);
        if(water<.01)return color;
        vec3 normal=vec3(.007*(ripple-.5),1.,.012*(surfaceNoise(uv*6.)-.5))*mat3(eyeWorld);
        vec3 ray=reflect(normalize(p),normal);
        vec3 reflection=vec3(.17,.21,.26);
        float t=.15;
        for(int i=0;i<RAY_STEPS;i++){
          float f=(float(i)+1.+.23*seed)/float(RAY_STEPS);
          float dt=.11+f*f*4.25;
          t+=dt;
          vec3 point=p+t*ray;
          if(point.z>-.01)break;
          vec2 probe=.5+.5*point.xy/(-point.z*projection);
          float edge=max(abs(probe.x-.5),abs(probe.y-.5));
          if(edge>=.5)break;
          float gap=-point.z-depthAt(probe);
          if(gap<0. || gap>dt*1.55)continue;
          point-=ray*min(dt,gap);
          probe=.5+.5*point.xy/(-point.z*projection);
          vec3 hit=textureLod(frame,probe,0.).rgb;
          reflection=mix(hit,reflection,smoothstep(.41,.5,edge));
          break;
        }
        float grazing=pow(max(0.,1.-dot(ray,normal)),3.);
        return mix(color,color*.58+reflection*(.11+.37*grazing),water);
      }
      vec3 shoulder(vec3 x) {
        // Keep texture in bright masonry while gently lifting the toe.
        return (x*(1.64*x+.072))/(x*(1.62*x+.50)+.166);
      }
      void main(){
        vec2 uv=coord-.5;
        float seed=noise(gl_FragCoord.xy);
        vec3 p=viewPoint(coord);
        vec3 raw=texture2D(frame,coord).rgb;
        float ao=indirect(p,seed);
        vec3 light=vec3(0.);
        for(int i=0;i<8;i++){
          float a=float(i)*2.39996+seed;
          vec2 offset=vec2(cos(a),sin(a))*(float(i)*1.95+1.)*pixel;
          vec3 halo=texture2D(frame,coord+offset).rgb;
          light+=max(vec3(0.),halo-.53);
        }
        vec3 color=puddles(p,raw*ao,seed)+light*.024;
        float luma=dot(color,vec3(.2126,.7152,.0722));
        color=mix(vec3(luma),color,.90);
        color=shoulder(max(vec3(0.),color*1.12));
        color+=vec3(.008,.015,.022)*exp(-luma*3.);
        color*=1.-.39*dot(uv,uv);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(seed-.5)*.017;
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),shader);
  quad.frustumCulled = false;
  const screen = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  return {
    resize(){
      const {width,height} = renderer.domElement;
      capture.setSize(width,height);
      shader.uniforms.pixel.value.set(1/width,1/height);
      const m = camera.projectionMatrix.elements;
      shader.uniforms.projection.value.set(1/m[0],1/m[5]);
    },
    render(){
      renderer.setRenderTarget(capture);
      renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(quad,screen);
    },
    dispose(){
      quad.geometry.dispose();
      shader.dispose();
      capture.dispose();
    }
  };
}
