import * as THREE from './vendor/three.module.js';

// A high, cool light grazes the parapets. Lamp filaments and window light
// are rendered into the same linear HDR buffer as the rest of the block.
const toSun = new THREE.Vector3(.16,.76,.85).normalize();

function addSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(248,32,18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false,
    uniforms: { toSun:{value:toSun} },
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 toSun;

      void main(){
        vec3 ray = normalize(direction);
        float h = max(0.,ray.y);
        vec3 horizon = vec3(.005,.036,.070);
        vec3 sky = mix(horizon,vec3(.00032,.00053,.0042),1.-exp(-h * 6.8));
        float mist = pow(max(0.,dot(ray,toSun)),8.);
        sky += vec3(.003,.018,.024)*mist;
        gl_FragColor = vec4(sky,1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 500;
  scene.add(sky);
}

function addLanterns(scene) {
  const aperture = new THREE.SphereGeometry(1,14,9);
  const lens = new THREE.MeshBasicMaterial({color:new THREE.Color(14,4.7,.84),fog:false});
  const field=document.createElement('canvas');
  field.width=field.height=256;
  const ctx=field.getContext('2d');
  const g=ctx.createRadialGradient(128,128,0,128,128,128);
  for(const [t,a] of [[0,1],[.06,.53],[.18,.19],[.38,.064],[.68,.016],[1,0]]) {
    g.addColorStop(t,'rgba(255,255,255,'+a+')');
  }
  ctx.fillStyle=g;
  ctx.fillRect(0,0,256,256);
  const halo=new THREE.SpriteMaterial({
    map:new THREE.CanvasTexture(field), color:new THREE.Color(1.15,.22,.038),
    fog:false, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending
  });
  const fixtures=scene.userData.streetLamps.map((position,i)=>{
    const bulb=new THREE.Mesh(aperture,lens);
    bulb.position.copy(position);
    bulb.scale.set(.145,.065,.285);
    bulb.name='lamp-glass';
    const corona=new THREE.Sprite(halo);
    corona.position.copy(position);
    corona.scale.setScalar(i===1 ? 7.7 : 6);
    scene.add(bulb,corona);
    return position;
  });
  // Light reflected from the wet entrance and the sky-facing birch.
  const gate=new THREE.PointLight(0x71eaff,26,8.5,2);
  gate.position.set(1.34,3.54,12.58);
  const canopy=new THREE.PointLight(0x78edff,34,11,2);
  canopy.position.set(5.16,9.23,20.5);
  scene.add(gate,canopy);
  for (const i of [1,0,2]) {
    const light = new THREE.PointLight(0xff9b54,i===1 ? 61 : 9,15,2);
    light.position.copy(fixtures[i]);
    light.position.y-=.34;
    scene.add(light);
  }
}

export function createLight({scene,sun}, renderer, coarse) {
  scene.fog = new THREE.Fog(0x102640,4,103);
  scene.background.setHex(0x020419);
  addLanterns(scene);
  scene.userData.windowNight.value = 1;
  addSky(scene);
  for (const light of scene.children) {
    if (light.isAmbientLight) {
      light.color.setHex(0x6f96e0);
      light.intensity = .078;
    } else if (light.isHemisphereLight) {
      light.color.setHex(0x69bbf6);
      light.groundColor.setHex(0x324268);
      light.intensity = .43;
    }
  }
  sun.color.setHex(0x7ccfff);
  sun.intensity = .66;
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
      if(!mesh.isMesh || mesh.material.isMeshBasicMaterial || mesh.material.isShaderMaterial || mesh.material.transparent || mesh.name==='neighbour-courtyards') return;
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
  // Both attachments need to support the selected sample count.
  const gl=renderer.getContext();
  const counts=format=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES) || [];
  const depth=coarse ? [] : counts(gl.DEPTH_COMPONENT24);
  const samples=coarse ? 0 : counts(hdr ? gl.RGBA16F : gl.RGBA8).find(n=>n<=4 && depth.includes(n));
  const capture = new THREE.WebGLRenderTarget(1,1,{
    type:hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthTexture:new THREE.DepthTexture(1,1),
    generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,
    samples:samples || 0,
  });
  // Only allocate the other side of a crossing while both worlds are visible.
  let projection;
  const shader = new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{
      frame:{value:capture.texture}, depthMap:{value:capture.depthTexture},
      virtualFrame:{value:null}, crossing:{value:0}, interior:{value:0}, eye:{value:camera.matrixWorld},
      clip:{value:new THREE.Vector2(camera.near,camera.far)}, pixel:{value:new THREE.Vector2()},
      projection:{value:new THREE.Vector2()},
    },
    defines:{ SAMPLES:coarse ? 6 : 12 },
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D frame,depthMap,virtualFrame;
      uniform mat4 eye;
      uniform float crossing,interior;
      uniform vec2 clip, pixel, projection;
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
      // Sparse sampling of the radiance pyramid avoids the bend of thin
      // light trails that a single broad horizontal blur introduces.
      vec3 halo(float level) {
        vec2 d = pixel*exp2(level)*.55;
        return .25*(textureLod(frame,coord+d,level).rgb+
          textureLod(frame,coord-d,level).rgb+
          textureLod(frame,coord+vec2(d.x,-d.y),level).rgb+
          textureLod(frame,coord+vec2(-d.x,d.y),level).rgb);
      }
      vec3 shoulder(vec3 x) {
        return x*(1.15*x+.225)/(x*(1.12*x+.414)+.265);
      }
      void main(){
        vec2 uv=coord-.5;
        float seed=noise(gl_FragCoord.xy);
        vec3 p=viewPoint(coord);
        vec3 raw=textureLod(frame,coord,0.).rgb;
        float ao=indirect(p,seed);
        float radius=clamp(log2(.0013/pixel.y),-.65,1.);
        vec3 glow=.24*max(vec3(0.),halo(2.4+radius)-.042)
                 +.42*max(vec3(0.),halo(4.35+radius)-.025)
                 +.34*max(vec3(0.),halo(6.+radius)-.018);
        vec3 color=raw*ao+glow;
        if(crossing>0.){
          // Project onto a sphere. The sky and distant walls get the same
          // angular resolution, even at grazing angles on the wet road.
          vec3 q=mat3(eye)*normalize(p);
          vec2 uvCell=vec2(atan(q.z,q.x)*11.459156,q.y*12.);
          uvCell.x+=.5*uvCell.y;
          vec2 f=fract(uvCell);
          float tri=step(1.,f.x+f.y);
          float grain=noise(floor(mod(uvCell,72.))+tri*37.);
          float phase=crossing+(grain-.5)*.21-.115*q.y;
          float k=smoothstep(.225,.775,phase);
          float rim=1.-smoothstep(.0,.075,abs(phase-.5));
          float side=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
          float edge=1.-smoothstep(.012,.065,min(side,abs(f.x+f.y-1.)));
          vec3 projected=textureLod(virtualFrame,coord,0.).rgb;
          projected+=.72*max(vec3(0.),textureLod(virtualFrame,coord,4.).rgb-.022);
          color=mix(color,projected,k)+rim*(.018+.52*edge)*vec3(.09,.8,1.);
        }
        color=mix(color,color*smoothstep(vec3(.015),vec3(.38),color)*vec3(.77,.94,1.08),.78*interior);
        float luma = dot(color,vec3(.2126,.7152,.0722));
        // More separation between the blue half-tones and tungsten highlights.
        color=shoulder(max(vec3(0.),mix(vec3(luma),color,1.04)*1.24));
        color=pow(color,vec3(1.08,1.095,1.035));
        color+=vec3(.00012,.00023,.0012)*exp(-luma*3.);
        color*=1.-.86*dot(uv,uv);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(seed-.5)*.013;
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),shader);
  quad.frustumCulled = false;
  const screen = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  return {
    resize(){
      const {width,height} = renderer.domElement;
      capture.setSize(width,height);
      projection?.setSize(width,height);
      shader.uniforms.pixel.value.set(1/width,1/height);
      const m = camera.projectionMatrix.elements;
      shader.uniforms.projection.value.set(1/m[0],1/m[5]);
    },
    render(virtual){
      const amount=virtual?.amount || 0;
      const full=amount>=1;
      shader.uniforms.interior.value=virtual?.interior || 0;
      shader.uniforms.crossing.value=0;
      shader.uniforms.clip.value.y=full ? virtual.camera.far : camera.far;
      if(amount>0 && !full){
        projection??=new THREE.WebGLRenderTarget(capture.width,capture.height,{
          type:capture.texture.type,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
        });
        renderer.setRenderTarget(projection);
        renderer.render(virtual.scene,virtual.camera);
        shader.uniforms.virtualFrame.value=projection.texture;
        shader.uniforms.crossing.value=amount;
      }
      renderer.setRenderTarget(capture);
      if(full) renderer.render(virtual.scene,virtual.camera);
      else renderer.render(scene,camera);
      renderer.setRenderTarget(null);
      renderer.render(quad,screen);
    },
    dispose(){
      quad.geometry.dispose();
      shader.dispose();
      capture.dispose();
      projection?.dispose();
    }
  };
}
