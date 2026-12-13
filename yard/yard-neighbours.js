import * as THREE from './vendor/three.module.js';
import {isWalkable, pointInRing} from './navigation.js';

const tau = Math.PI * 2;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Each silhouette is a single indexed mesh. Pieces carry a joint number so all
// neighbours in the same clothing can walk and look around in one draw call.
function makeTailor(human=false,distant=false) {
  const positions=[], normals=[], colors=[], joints=[], surfaces=[], indices=[];
  let surface=0;
  const sphere = new THREE.SphereGeometry(1,distant?6:human?8:10,distant?3:human?5:7);
  const tube = new THREE.CylinderGeometry(.82,1,1,distant?4:human?6:9);
  const cone = new THREE.ConeGeometry(1,1,6);
  const block = new THREE.BoxGeometry(1,1,1);
  const transform = new THREE.Object3D(), normalMatrix = new THREE.Matrix3();
  const vec = new THREE.Vector3(), color = new THREE.Color();
  const up = new THREE.Vector3(0,1,0);
  function add(shape, joint, tint) {
    transform.updateMatrix();
    normalMatrix.getNormalMatrix(transform.matrix);
    color.set(tint);
    const first = joints.length, verts = shape.attributes.position, dirs = shape.attributes.normal;
    for (let i=0; i<verts.count; i++) {
      vec.fromBufferAttribute(verts,i).applyMatrix4(transform.matrix);
      positions.push(vec.x,vec.y,vec.z);
      vec.fromBufferAttribute(dirs,i).applyNormalMatrix(normalMatrix);
      normals.push(vec.x,vec.y,vec.z);
      const shades=shape.attributes.color;
      if(shades) colors.push(color.r*shades.getX(i),color.g*shades.getY(i),color.b*shades.getZ(i));
      else colors.push(color.r,color.g,color.b);
      joints.push(joint); surfaces.push(surface);
    }
    for (const index of shape.index.array) indices.push(first+index);
  }
  function piece(shape, joint, tint, x,y,z, w,h,d, tilt=0, roll=0) {
    if (distant && Math.max(w,h,d)<.033) return;
    transform.position.set(x,y,z); transform.scale.set(w,h,d);
    transform.rotation.set(tilt,0,roll); add(shape,joint,tint);
  }
  function limb(joint,tint,a,b,radius,depth=1) {
    if (distant && radius<.011) return;
    vec.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    transform.scale.set(radius,vec.length(),radius*depth);
    transform.quaternion.setFromUnitVectors(up,vec.normalize());
    transform.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    add(tube,joint,tint);
  }
  // Elliptical sections give clothes a fitted shoulder, collar and hem.
  function loft(joint,tint,sections,segments=12,model) {
    const p=[], shades=[],faces=[];
    if (distant) segments=Math.min(segments,6);
    const rows=sections.map((_,i)=>i).filter(i=>!distant || i%3===0 || i===sections.length-1);
    for (const row of rows) for (let i=0;i<segments;i++) {
      const [y,w,d,z=0,x=0]=sections[row], a=i/segments*tau;
      const v={x:x+Math.cos(a)*w,y,z:Math.sin(a)*d+z,r:1,g:1,b:1};
      if(model) model(v,a,row);
      p.push(v.x,v.y,v.z); shades.push(v.r,v.g,v.b);
    }
    for (let row=0;row<rows.length-1;row++) for (let i=0;i<segments;i++) {
      const a=row*segments+i,b=row*segments+(i+1)%segments;
      faces.push(a,a+segments,b,b,a+segments,b+segments);
    }
    const geo=new THREE.BufferGeometry();
    geo.setIndex(faces); geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    geo.computeVertexNormals();
    transform.position.set(0,0,0); transform.rotation.set(0,0,0); transform.scale.set(1,1,1);
    add(geo,joint,tint); geo.dispose();
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices); geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('joint',new THREE.Float32BufferAttribute(joints,1));
    geo.setAttribute('surface',new THREE.Float32BufferAttribute(surfaces,1));
    [sphere,tube,cone,block].forEach(shape=>shape.dispose());
    return geo;
  }
  return {oval:(...args)=>piece(sphere,...args), box:(...args)=>piece(block,...args),
    point:(...args)=>piece(cone,...args), limb, loft, finish, surface:value=>{surface=value;}};
}

const outfits = [
  {coat:0x596354, dyes:[0x596354,0x535c67,0x716453], trim:0x414a40, jeans:0x455362, boot:0x483e37, skin:0xc29a7e, hair:0x39332d, style:'cap'},
  {coat:0x8c5148, dyes:[0x8c5148,0x54656b,0x766266], trim:0x6b3f3a, jeans:0x3d4149, boot:0x534239, skin:0xd5ad96, hair:0x483a32, style:'long'},
  {coat:0xa09279, dyes:[0xa09279,0x807d72,0x88917f], trim:0x726958, jeans:0x53534d, boot:0x4e4540, skin:0xc99f86, hair:0x797265, style:'scarf'},
  {coat:0x475c72, dyes:[0x475c72,0x515e55,0x6a5153], trim:0x697580, jeans:0x526780, boot:0x666961, skin:0xc79d80, hair:0x302d28, style:'hood'},
  {coat:0x737882, dyes:[0x737882,0x7d695b,0x53676d], trim:0x4d545e, jeans:0x41464a, boot:0x6b5c53, skin:0xd8ad93, hair:0x4d3e35, style:'knit'},
];

const bell=(n,width)=>Math.exp(-((n/width)**2));
function tailorFace(g,{skin,hair,style}) {
  const head=1, slimmer=style==='long'?.935:style==='hood'?.95:1;
  const jaw=style==='cap'?.085:style==='scarf'?.025:style==='long'?-.10:-.065;
  const profile=[
    [1.507,.027,.039,.037],[1.518,.045,.059,.030],[1.532,.064,.071,.019],[1.546,.076,.078,.013],
    [1.556,.080,.080,.011],[1.564,.083,.080,.010],[1.571,.084,.082,.009],[1.579,.086,.083,.008],
    [1.587,.087,.085,.006],[1.595,.088,.087,.005],[1.603,.090,.089,.004],[1.614,.093,.092,.003],
    [1.627,.096,.092,.002],[1.634,.096,.092,.002],[1.643,.096,.093,.002],[1.652,.096,.095,.001],
    [1.662,.095,.096,.001],[1.678,.094,.095,0],[1.698,.092,.093,-.002],[1.722,.084,.086,-.005],
    [1.748,.068,.071,-.009],[1.765,.046,.048,-.010],[1.776,.001,.001,-.012],
  ];
  g.surface(4);
  g.loft(head,skin,profile,32,(v,a)=>{
    const front=Math.max(0,Math.sin(a)), x=Math.abs(v.x), y=v.y;
    const orbit=bell(x-.039,.026)*bell(y-1.639,.010);
    const brow=bell(x-.039,.030)*bell(y-1.655,.010);
    const cheek=bell(x-.054,.027)*bell(y-1.612,.019);
    const nose=.017*bell(x,.014)*bell(y-1.625,.032)+.021*bell(x,.018)*bell(y-1.602,.015)
      +.008*bell(x-.016,.008)*bell(y-1.597,.007);
    const mouth=bell(x,.033)*(.009*bell(y-1.573,.007)+.008*bell(y-1.558,.005));
    v.x*=slimmer*(1+jaw*bell(y-1.548,.035));
    v.z+=front*(nose+mouth+.007*cheek+.004*brow-.008*orbit+.010*bell(x,.037)*bell(y-1.533,.011));
    const blush=front*(.13*cheek+.12*bell(x,.021)*bell(y-1.60,.013));
    const shade=1-front*(.13*orbit+.18*bell(x,.021)*bell(y-1.587,.005)+.08*bell(x-.065,.019)*bell(y-1.573,.025));
    v.r=shade*(1+blush*.25);v.g=shade*(1-blush*.55);v.b=shade*(1-blush*.50);
  });
  g.surface(0);
  for(const s of [-1,1]) {
    g.oval(head,skin,s*.094*slimmer,1.622,-.006,.014,.026,.014,-.13,-s*.13);
    g.oval(head,new THREE.Color(skin).multiplyScalar(.73),s*.098*slimmer,1.624,.001,.008,.015,.008);
  }
  // A continuous hairline follows the temples and drops behind the ears.
  const hairRings=[[1.695,.096,.097,-.002],[1.705,.097,.100,-.003],[1.725,.093,.099,-.005],
    [1.749,.078,.084,-.009],[1.773,.046,.055,-.015],[1.780,.0005,.001,-.017]];
  g.surface(5);
  g.loft(head,hair,hairRings,23,(v,a,row)=>{
    const front=(1+Math.sin(a))*.5, fringe=style==='hood'?.012*Math.sin(5*a+.6):0;
    const temple=THREE.MathUtils.smoothstep(1-front,.09,.78);
    v.y-=(.113*temple+fringe+.006*Math.sin(3*a+.6))*(1-row/(hairRings.length-1))**2;
    if(style==='hood'||style==='scarf') {
      const part=style==='hood'?.4:-.65;
      const sweep=Math.cos(a-part);
      v.y+=.014*sweep*(1-row/(hairRings.length-1))+.006*Math.sin(7*a+row)*front*(1-row/6);
      v.x+=.008*sweep*row/6;
    }
    const streak=.84+.16*Math.cos(17*a+row*.43);v.r=streak;v.g=streak;v.b=streak;
  });
  g.surface(0);
  if(style==='cap'){
    g.loft(head,0x3f4540,[[1.699,.097,.096],[1.715,.103,.106],[1.731,.104,.104],[1.756,.088,.088],
      [1.774,.053,.060],[1.782,.001,.001]],18);
    g.oval(head,0x424a44,0,1.708,.079,.090,.008,.073,.08);
  } else if(style==='knit') {
    g.loft(head,0x63676a,[[1.687,.098,.098],[1.698,.103,.103],[1.716,.102,.105],[1.751,.098,.098],
      [1.779,.079,.075,-.010],[1.796,.052,.045,-.018],[1.800,.001,.001,-.025]],20,
      (v,a,row)=>{const thread=.83+.17*Math.cos(18*a+row*.06);v.r=v.g=v.b=thread;});
  } else if(style==='long') {
    g.oval(head,hair,0,1.601,-.072,.087,.119,.052,-.05);
    g.oval(head,hair,-.075,1.578,-.036,.022,.103,.044,-.20);
  }
}

// Narrow, angled creases follow each panel around the body. Their relief and
// shading are baked into the mesh and share the same moving joint as the cloth.
function fabric(v,a,row) {
  const fall=Math.sin(3*a+v.y*17)+.45*Math.sin(5*a-v.y*12);
  v.y+=.0045*fall;
  const shade=.96+.045*fall+.027*Math.sin(row*1.7+a*2);
  v.r=shade; v.g=shade; v.b=shade;
}

function person(clothes,distant=false) {
  const g=makeTailor(true,distant), {coat,trim,jeans,boot,skin,style}=clothes;
  const longer=style==='long', hoodie=style==='hood', hem=longer?.739:hoodie?.883:.914;
  const width=longer?.92:style==='scarf'?1.06:1;
  g.surface(2);
  g.loft(0,jeans,[[.824,.111,.080,-.009],[.880,.151,.099,-.005],[.955,.150,.090]],16,fabric);
  g.surface(1);
  const mid=longer?.159:.144, skirt=longer?.041:0;
  const rows=[[hem,.176+skirt,.109+skirt,-.006],[hem+.009,.179+skirt,.110+skirt,-.005],[hem+.030,.173+skirt,.108+skirt,-.005],
    [.994,mid+.014,.102,-.007],[1.020,mid+.008,.108,-.005],[1.048,mid+.012,.109,-.005],
    [1.093,mid,.102,-.007],[1.128,mid+.007,.108,-.006],[1.205,.162,.117,-.004],
    [1.289,.179,.124,-.001],[1.350,.185,.115,-.004],[1.394,.178,.098,-.011],
    [1.432,.141,.081,-.010],[1.454,.088,.064,-.002],[1.458,.062,.054,0]];
  const torsoRows=rows.map(([y,w,d,z])=>[y,w*width,d,z]);
  g.loft(0,coat,torsoRows,18,(v,a,row)=>{
    fabric(v,a,row);
    const seam=bell(Math.cos(a),.13)*Math.max(0,Math.sin(a));
    v.z-=seam*.005;
    const shade=1-.065*seam;
    v.r*=shade;v.g*=shade;v.b*=shade;
  });
  const trimShade=new THREE.Color(coat).lerp(new THREE.Color(trim),.6);
  g.loft(0,trimShade,[[hem-.001,(.175+skirt)*width,.108+skirt,-.005],[hem+.012,(.178+skirt)*width,.109+skirt,-.005]],18,fabric);
  if(longer){
    g.loft(0,trimShade,[[1.039,.176*width,.114,-.006],[1.073,.172*width,.113,-.006]],18,fabric);
    g.box(0,0x806f60,.004,1.055,.111,.038,.023,.005);
  } else if(style==='knit') {
    g.loft(0,trim,[[1.202,.164,.119,-.004],[1.215,.167,.121,-.004],[1.259,.177,.125,-.002]],18,fabric);
  }
  const front=(y,z)=>[0,y,z];
  const zip=[front(hem+.014,.104+skirt),front(1.025,.105),front(1.096,.096),front(1.20,.113),front(1.291,.124),front(1.348,.111),front(1.391,.093)];
  for(let i=1;i<zip.length;i++) g.limb(0,trimShade,zip[i-1],zip[i],hoodie?.002:.003);
  g.box(0,0x93918c,0,1.321,.118,.007,.015,.003);
  for(const s of [-1,1]) {
    const arm=s<0?2:3, fore=s<0?4:5, thigh=s<0?6:7, shin=s<0?8:9;
    const section=(y,x,z,w,d)=>[y,w,d,z,s*x];
    const panel=(joint,color,rows,segments=10)=>g.loft(joint,color,rows.map(r=>section(...r)),segments,fabric);
    g.surface(1);
    g.limb(0,trimShade,[s*.135,1.038,.052],[s*.084,.993,.089],.004);
    if(style==='cap'){
      const patch=[[1.221,.084,.093,.041,.013],[1.235,.084,.095,.047,.015],
        [1.293,.084,.101,.049,.015],[1.306,.083,.101,.048,.014]];
      panel(0,trimShade,patch);
      panel(0,coat,[[1.285,.084,.109,.046,.013],[1.304,.083,.107,.049,.016],[1.312,.083,.105,.047,.015]]);
      g.oval(0,0x65655a,s*.084,1.294,.123,.004,.004,.002);
    }
    // Sleeves taper from the sloping shoulder to a slightly gathered cuff.
    panel(arm,coat,[[1.103,.216,-.022,.050,.054],[1.122,.219,-.024,.058,.066],
      [1.147,.217,-.024,.059,.065],[1.165,.216,-.023,.053,.058],[1.202,.211,-.019,.063,.071],
      [1.266,.201,-.015,.068,.075],[1.329,.184,-.011,.072,.077],[1.378,.174,-.013,.064,.071],
      [1.409,.160,-.017,.049,.051],[1.425,.143,-.016,.023,.024]]);
    panel(fore,coat,[[.919,.225,.043,.039,.043],[.942,.226,.041,.046,.048],
      [.958,.227,.038,.049,.048],[.976,.228,.029,.045,.045],[1.014,.226,.017,.053,.057],
      [1.064,.222,-.003,.057,.063],[1.087,.220,-.017,.053,.053],[1.105,.219,-.020,.058,.063],
      [1.123,.218,-.024,.057,.061],[1.135,.217,-.024,.051,.056]]);
    panel(fore,trimShade,[[.908,.226,.046,.037,.038],[.919,.226,.044,.040,.042],[.933,.226,.043,.041,.043]]);
    g.surface(0);
    // Thumb and knuckles sit on the inside and forward edge of a relaxed hand.
    g.loft(fore,skin,[[.797,.007,.011,.061,s*.229],[.808,.019,.019,.067,s*.229],
      [.831,.023,.026,.067,s*.230],[.850,.026,.028,.062,s*.230],[.871,.024,.027,.059,s*.227],
      [.890,.020,.022,.053,s*.225],[.917,.018,.021,.047,s*.225]],10);
    g.oval(fore,skin,s*.212,.854,.081,.013,.028,.013,-.27,-s*.16);
    g.surface(2);
    panel(thigh,jeans,[[.467,.088,.012,.056,.063],[.496,.089,.012,.060,.074],
      [.522,.090,.008,.064,.066],[.544,.091,.005,.060,.066],[.592,.092,0,.071,.082],
      [.690,.090,-.007,.078,.096],[.781,.085,-.009,.085,.104],[.863,.080,-.007,.085,.099],
      [.910,.078,-.007,.081,.092]]);
    panel(shin,jeans,[[.124,.097,-.018,.051,.056],[.139,.098,-.017,.058,.062],
      [.156,.097,-.011,.061,.061],[.172,.097,-.017,.054,.059],[.198,.096,-.014,.057,.061],
      [.249,.096,-.023,.051,.060],[.314,.094,-.029,.056,.070],[.371,.091,-.021,.064,.071],
      [.427,.089,-.002,.058,.065],[.461,.089,.004,.054,.059],[.481,.089,.012,.061,.065],
      [.506,.090,.013,.059,.071]]);
    g.surface(0);
    const shoeColor=new THREE.Color(boot), sole=shoeColor.clone().multiplyScalar(.64);
    const foot=s<0?10:11;
    const shoe=(color,rows)=>g.loft(foot,color,rows.map(r=>section(...r)),14,(v,a)=>{
      v.x-=s*.008*Math.max(0,Math.sin(a));const tone=.90+.10*Math.sin(a);v.r=v.g=v.b=tone;
    });
    shoe(sole,[[.015,.098,.047,.061,.122],[.025,.098,.050,.064,.125],[.044,.098,.049,.064,.124]]);
    shoe(boot,[[.038,.098,.046,.063,.122],[.055,.098,.045,.063,.123],[.073,.098,.035,.060,.112],
      [.091,.098,.024,.055,.091],[.115,.098,-.006,.052,.059],[.159,.098,-.017,.050,.051]]);
    for(let i=0;i<3;i++) g.limb(foot,sole,[s*.098-.020,.094-i*.004,.077+i*.010],[s*.098+.019,.095-i*.004,.074+i*.010],.0025);
    g.surface(1);
    if(hoodie) g.limb(0,0xa6a39b,[s*.049,1.424,.069],[s*.048,1.301,.116],.0025);
    else if(style!=='scarf'){
      // Folded stand collar, dark below the turn of the cloth.
      g.limb(0,trimShade,[s*.061,1.453,.050],[s*.035,1.398,.087],.008);
      if(longer) g.limb(0,trimShade,[s*.073,1.42,.066],[s*.034,1.346,.112],.007);
    }
  }
  g.surface(0);
  g.loft(0,skin,[[1.431,.061,.052,0],[1.460,.054,.053,.003],[1.486,.045,.046,.006],[1.534,.048,.048,.014]],16);
  tailorFace(g,clothes);
  if(style==='hood') {
    g.surface(1);
    g.oval(0,trim,0,1.407,-.069,.113,.078,.092);
  } else if(style==='scarf') {
    g.surface(3);
    g.loft(0,0x746052,[[1.413,.083,.073],[1.431,.093,.076],[1.444,.084,.085],
      [1.461,.091,.078],[1.48,.078,.069],[1.489,.067,.060]],16,fabric);
    g.loft(0,0x866b59,[[1.238,.023,.008,.119,-.060],[1.259,.028,.009,.121,-.062],
      [1.327,.032,.011,.121,-.062],[1.408,.030,.012,.082,-.057],[1.447,.024,.015,.069,-.041]],10,fabric);
  }
  return g.finish();
}

function animal(cat,distant=false) {
  const g=makeTailor(false,distant), fur=cat?0x846b50:0x9a784f, dark=cat?0x493f35:0x514539;
  const chest=cat?0xad9479:0xbba385;
  g.oval(0,fur,0,.46,0,.183,.22,.46);
  g.oval(0,chest,0,.50,.29,.154,.218,.173,-.22);
  g.oval(0,dark,0,.605,-.10,.157,.09,.30);
  g.oval(1,fur,0,.68,.397,.145,.16,.152);
  g.oval(1,chest,0,.629,cat?.494:.534,.089,.073,cat?.073:.125);
  g.oval(1,0x302a27,0,.655,cat?.554:.64,.039,.027,.029);
  if (!cat) g.oval(1,0x4d635a,0,.598,.349,.144,.038,.113,-.38);
  for (const side of [-1,1]) {
    g.oval(1,0x33291f,side*.083,.713,.505,.017,.016,.012);
    if(cat) {
      g.point(1,dark,side*.088,.827,.375,.073,.152,.073,0,-side*.17);
      g.point(1,0xb18a80,side*.088,.825,.403,.043,.095,.023,0,-side*.17);
    } else g.oval(1,dark,side*.128,.681,.345,.056,.127,.067,-.12,-side*.10);
    for (const front of [true,false]) {
      const z=front?.263:-.266, joint=10+(front?0:2)+(side<0?0:1);
      g.oval(joint,fur,side*.116,.391,z,.063,.131,.086);
      g.limb(joint,fur,[side*.119,.39,z],[side*.12,.21,z+(front?-.009:.055)],.047);
      g.limb(joint+6,chest,[side*.12,.215,z+(front?-.009:.055)],[side*.122,.059,z+.018],.039);
      g.oval(joint+10,chest,side*.122,.045,z+.054,.049,.043,.076);
    }
  }
  const root=[0,.513,-.36], elbow=[.052,cat?.678:.48,-.61], tip=[.12,cat?.92:.57,cat?-.67:-.83];
  g.limb(14,fur,root,elbow,cat?.041:.061);
  g.limb(15,dark,elbow,tip,cat?.032:.044);
  return g.finish();
}

// Pigment sits on the face mesh itself. Mipmaps filter the eyes, lips and brow
// at street distance. All five profiles share this small, skin-relative map.
function makeFacePigment() {
  const size=192, data=new Uint8Array(size*size*4), base=[195,157,135];
  const smooth=THREE.MathUtils.smoothstep;
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=(i+.5)/size*.204-.102, y=1.505+(j+.5)/size*.20, ax=Math.abs(x);
    const colour=base.slice();
    function tint(r,g,b,amount) {
      colour[0]+=(r-colour[0])*amount;colour[1]+=(g-colour[1])*amount;colour[2]+=(b-colour[2])*amount;
    }
    const eyeX=(ax-.039)/.017, eyeY=y-1.638, almond=Math.max(0,1-eyeX*eyeX);
    const eyeLine=.0009*eyeX;
    const lowerLid=eyeLine-.0045*almond,upperLid=eyeLine+.0058*almond;
    const ends=1-smooth(Math.abs(eyeX),.93,1.08);
    tint(167,125,108,.32*bell(ax-.041,.028)*bell(eyeY,.015));
    tint(157,111,94,.42*bell(eyeY-upperLid-.0035,.0014)*ends);
    const whites=ends*smooth(eyeY,lowerLid-.001,lowerLid+.0004)*(1-smooth(eyeY,upperLid-.0006,upperLid+.0007));
    tint(211,199,181,whites);
    const iris=Math.hypot(ax-.039,eyeY-.0005);
    tint(84,70,53,whites*(1-smooth(iris,.0053,.0066)));
    tint(54,47,40,whites*(1-smooth(iris,.0025,.0036)));
    tint(227,217,201,whites*.76*(1-smooth(Math.hypot(x-(x<0?-.039:.039)+.0017,eyeY-.0021),.0004,.0016)));
    tint(97,75,63,.82*ends*bell(eyeY-upperLid,.0011));
    tint(221,177,150,.49*ends*bell(eyeY-lowerLid+.0018,.0018));
    const browX=(ax-.041)/.023, arch=1.652+.0037*(1-browX*browX)-.0024*browX;
    const browWidth=.0011+.0021*(1-smooth(browX,-.9,1.0));
    const strand=.82+.18*Math.sin(x*3950-y*1820);
    tint(80,63,52,strand*bell(y-arch,browWidth)*(1-smooth(Math.abs(browX),.79,1.08)));
    tint(150,99,82,.61*bell(ax-.011,.0046)*bell(y-1.596,.002));
    tint(175,117,101,.35*bell(x,.005)*bell(y-1.580,.006));
    const mouthX=ax/.032, mouthEnds=1-smooth(mouthX,.78,1.10);
    const seam=1.563+.0015*mouthX-.0007*bell(ax,.005);
    const upper=seam+.0046*(1-smooth(mouthX,.15,1))+.0020*bell(ax-.009,.005);
    const lower=seam-.0057*(1-smooth(mouthX,.04,.96));
    tint(161,99,88,.78*mouthEnds*smooth(y,seam-.0005,seam+.001)*(1-smooth(y,upper-.001,upper+.001)));
    tint(184,123,111,.87*mouthEnds*smooth(y,lower-.0011,lower+.001)*(1-smooth(y,seam-.001,seam)));
    tint(123,80,71,.75*mouthEnds*bell(y-seam,.0011));
    tint(216,153,135,.57*bell(x-.003,.016)*bell(y-seam+.0035,.0014));
    const offset=4*(j*size+i);
    for(let k=0;k<3;k++) data[offset+k]=Math.min(255,Math.round(128*(colour[k]/base[k])**2.2));
    data[offset+3]=255;
  }
  const map=new THREE.DataTexture(data,size,size);
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true; map.needsUpdate=true;
  return map;
}

// Rigid pieces meet at anatomical pivots; positions and lighting normals use
// the same rotations. Leg angles are solved once per visible instance.
function articulatedMaterial(isAnimal) {
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  if(!isAnimal) material.facePigment=makeFacePigment();
  const hinges=isAnimal ? `
    if(joint==1.0) {
      pitch(p,n,vec3(0.,.56,.31),motion.w);
      turn(p,n,vec3(0.,.56,.31),motion.z);
    } else if(joint==14. || joint==15.) {
      if(joint==15.) turn(p,n,vec3(.052,0.,-.61),.18*motion.y+.16*motion.x);
      turn(p,n,vec3(0.,.513,-.36),motion.y*.43);
    } else if(joint>=10.) {
      float leg=joint>=20.?joint-20.:joint>=16.?joint-16.:joint-10.;
      vec4 pair=leg<2.?frontLegs:hindLegs;
      vec2 angles=mod(leg,2.)<.5?pair.xy:pair.zw;
      float z=leg<2.?.263:-.266;
      if(joint>=20.) pitch(p,n,vec3(0.,.059,z+.018),-angles.x-angles.y);
      if(joint>=16.) pitch(p,n,vec3(0.,.215,z+(leg<2.?-.009:.055)),angles.y);
      pitch(p,n,vec3(0.,.425,z),angles.x);
    }
    p.y+=motion.y*.004*smoothstep(.35,.68,p.y);
  ` : `
    if(joint==1.) {
      pitch(p,n,vec3(0.,1.49,0.),motion.w);
      turn(p,n,vec3(0.,1.49,0.),motion.z);
    } else if(joint>=2.) {
      float side=mod(joint,2.)<.5 ? -1. : 1.;
      float swing=motion.x*side;
      if(joint<6.) {
        if(joint>=4.) pitch(p,n,vec3(side*.235,1.12,-.018),-.20-.17*max(0.,-swing)+side*.08*motion.y);
        pitch(p,n,vec3(side*.194,1.39,0.),swing*.45+side*.10+.055*motion.y);
      } else {
        vec2 angles=side<0.?frontLegs.xy:frontLegs.zw;
        if(joint>=10.) pitch(p,n,vec3(side*.098,.13,-.017),-angles.x-angles.y);
        if(joint>=8.) pitch(p,n,vec3(side*.096,.49,.013),angles.y);
        pitch(p,n,vec3(side*.086,.91,0.),angles.x);
      }
    }
    float upperBody=smoothstep(.84,1.44,p.y);
    turn(p,n,vec3(0.,.92,0.),-.095*motion.x*upperBody);
    p.y+=motion.y*.005*upperBody;
    p.x+=(.018*motion.x+.005*motion.y)*smoothstep(.15,.96,p.y);
  `;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`
      attribute float joint;
      attribute vec4 motion;
      attribute vec4 frontLegs;
      ${isAnimal ? 'attribute vec4 hindLegs;' : ''}
      void pitch(inout vec3 p,inout vec3 n,vec3 pivot,float angle) {
        float c=cos(angle),s=sin(angle); mat2 rot=mat2(c,s,-s,c);
        p.yz=pivot.yz+rot*(p.yz-pivot.yz); n.yz=rot*n.yz;
      }
      void turn(inout vec3 p,inout vec3 n,vec3 pivot,float angle) {
        float c=cos(angle),s=sin(angle); mat2 rot=mat2(c,-s,s,c);
        p.xz=pivot.xz+rot*(p.xz-pivot.xz); n.xz=rot*n.xz;
      }
      void neighbourPose(inout vec3 p,inout vec3 n){${hinges}}
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nvec3 posedPosition = position; neighbourPose(posedPosition, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = posedPosition;');
    if(!isAnimal) {
      shader.uniforms.facePigment={value:material.facePigment};
      shader.vertexShader=`
        attribute float surface;
        attribute vec3 garmentDye;
        varying vec4 vTailoring;
      `+shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        vTailoring=vec4(position,surface);
        if(surface==1.) vColor.rgb*=garmentDye;
      `);
      shader.fragmentShader='uniform sampler2D facePigment;\nvarying vec4 vTailoring;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=vTailoring.xyz;
        if(vTailoring.w>3.5 && vTailoring.w<4.5) {
          vec2 uv=vec2(p.x/.204+.5,(p.y-1.505)/.20);
          diffuseColor.rgb*=mix(vec3(1.),texture2D(facePigment,uv).rgb*(255./128.),smoothstep(.043,.075,p.z));
        } else if(vTailoring.w>4.5) {
          float strand=atan(p.x,p.z)*45.-(p.y-1.67)*46.;
          diffuseColor.rgb*=1.+.11*cos(strand)*(1.-smoothstep(.5,2.,fwidth(strand)));
        } else if(vTailoring.w>.5) {
          float denim=step(1.5,vTailoring.w);
          float across=(p.x+.65*p.z)*mix(1750.,1200.,denim);
          float along=(p.y+denim*p.x*.6)*mix(1570.,950.,denim);
          // Fade each thread frequency before it reaches the pixel footprint.
          float weave=cos(across)*(1.-smoothstep(1.,3.,fwidth(across)))
                     +cos(along)*(1.-smoothstep(1.,3.,fwidth(along)));
          float slub=sin(234.*p.y+7.*sin(25.*p.x))*(1.-smoothstep(.004,.016,fwidth(p.y)));
          diffuseColor.rgb*=1.+.037*weave+.023*slub;
        }
      `);
    }
  };
  material.customProgramCacheKey=()=>isAnimal?'ural-animal-walk':'ural-human-walk';
  return material;
}

// During stance the ankle travels backwards at sidewalk speed. During swing
// it clears the ground and returns to the next heel strike with matching speed.
function legDimensions(hipHeight,kneeHeight,ankleHeight,kneeZ,ankleZ,bend) {
  return {
    height:hipHeight-ankleHeight, ankleZ, bend,
    thigh:Math.hypot(hipHeight-kneeHeight,kneeZ), shin:Math.hypot(kneeHeight-ankleHeight,ankleZ-kneeZ),
    restHip:Math.atan2(kneeZ,hipHeight-kneeHeight), restShin:Math.atan2(ankleZ-kneeZ,kneeHeight-ankleHeight),
  };
}
const personLeg=legDimensions(.91,.49,.13,.013,-.017,1);
const foreleg=legDimensions(.425,.215,.059,-.009,.018,-1);
const hindleg=legDimensions(.425,.215,.059,.055,.018,1);

function plantFoot(angles,index,leg,phase,stride,contact,lift,pelvis,gait) {
  const cycle=phase%1, swing=Math.max(0,(cycle-contact)/(1-contact));
  const recovery=swing*swing*(3-2*swing);
  const z=leg.ankleZ+stride*(contact*.5-cycle+recovery)*gait;
  const height=leg.height+pelvis-lift*16*swing*swing*(1-swing)*(1-swing)*gait;
  const reach=THREE.MathUtils.clamp(Math.hypot(z,height),Math.abs(leg.thigh-leg.shin)+.0001,leg.thigh+leg.shin);
  const aim=Math.atan2(z,height);
  const thighCos=(leg.thigh**2+reach**2-leg.shin**2)/(2*leg.thigh*reach);
  const shinCos=(leg.shin**2+reach**2-leg.thigh**2)/(2*leg.shin*reach);
  const hip=leg.restHip-aim-leg.bend*Math.acos(THREE.MathUtils.clamp(thighCos,-1,1));
  const shin=leg.restShin-aim+leg.bend*Math.acos(THREE.MathUtils.clamp(shinCos,-1,1));
  angles[index]=hip;
  angles[index+1]=shin-hip;
}

function sidewalkRuns(layout) {
  const runs=[];
  for (const road of layout.roads || []) {
    const pedestrian=road.id==='spawn-pedestrian-link', points=road.centerline;
    if (!points?.length) continue;
    for (let i=1;i<points.length;i++) {
      const [x,z]=points[i-1], dx=points[i][0]-x, dz=points[i][1]-z, span=Math.hypot(dx,dz);
      if(span<4) continue;
      const tx=dx/span,tz=dz/span;
      for (const side of [-1,1]) {
        const offset=side*(pedestrian?.39:road.widthM/2+.92);
        const ax=x-tz*offset,az=z+tx*offset;
        let start=null;
        for(let d=0;d<=span+1.6;d+=1.55) {
          const px=ax+tx*d,pz=az+tz*d;
          const clear=d<=span && pointInRing(px,pz,layout.walkable) && isWalkable(layout,px,pz,.52);
          if(clear && start===null) start=d;
          if(!clear && start!==null) {
            const length=d-1.55-start;
            if(length>=4.5) runs.push({x:ax+tx*start,z:az+tz*start,tx,tz,length,pedestrian,road:road.id});
            start=null;
          }
        }
      }
    }
  }
  return runs;
}

export function createYardNeighbours(scene,layout) {
  const runs=sidewalkRuns(layout), actors=[];
  const group=new THREE.Group();
  group.name='ural-yard-neighbours';
  group.userData.dynamicYard=true;
  scene.add(group);
  if(!runs.length) return {group,actors,update(){}};
  let seed=3657181;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const west=Math.min(...layout.walkable.map(p=>p[0])),east=Math.max(...layout.walkable.map(p=>p[0]));
  const north=Math.min(...layout.walkable.map(p=>p[1])),south=Math.max(...layout.walkable.map(p=>p[1]));
  const foreground=runs.filter(r=>r.pedestrian).sort((a,b)=>
    Math.hypot(a.x-layout.spawn.x,a.z-layout.spawn.z)-Math.hypot(b.x-layout.spawn.x,b.z-layout.spawn.z));
  const streets=[...new Set(runs.map(r=>r.road))].map(id=>runs.filter(r=>r.road===id));
  const humanMaterial=articulatedMaterial(false),animalMaterial=articulatedMaterial(true);
  const batches=Array.from({length:outfits.length+2},(_,index)=>{
    const capacity=28;
    const makeGeometry=distant=>index<5?person(outfits[index],distant):animal(index===6,distant);
    const distant=makeGeometry(true);
    let full=null;
    const mesh=new THREE.InstancedMesh(distant,index<5?humanMaterial:animalMaterial,capacity);
    mesh.name=index<5?'courtyard-pedestrians':index===5?'courtyard-dogs':'courtyard-cats';
    function poseAttribute(name) {
      const attr=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
      distant.setAttribute(name,attr);
      return attr;
    }
    const motion=poseAttribute('motion'),frontLegs=poseAttribute('frontLegs');
    const hindLegs=index>=5?poseAttribute('hindLegs'):null;
    let dye;
    if(index<5) {
      dye=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3).fill(1),3);
      dye.setUsage(THREE.DynamicDrawUsage);distant.setAttribute('garmentDye',dye);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;mesh.frustumCulled=false; group.add(mesh);
    function selectDetail(near) {
      if (near && !full) {
        full=makeGeometry(false);
        for (const [name,attr] of Object.entries(distant.attributes)) {
          if (attr.isInstancedBufferAttribute) full.setAttribute(name,attr);
        }
      }
      mesh.geometry=near?full:distant;
    }
    mesh.addEventListener('dispose',()=>{
      const inactive=mesh.geometry===full?distant:full;
      inactive?.dispose();
    });
    return {mesh,motion,frontLegs,hindLegs,dye,distant,selectDetail,needsFull:false};
  });
  let humans=0;
  function add(run,profile,ox,oz) {
    const human=profile<5,teen=profile===3 || profile===4;
    const kind=human?(teen?'youth':'adult'):(profile===5?'dog':'cat');
    const position=(.1+.8*random())*run.length;
    const scale=human?(teen?.80+random()*.14:.90+random()*.16):profile===5?.78+random()*.34:.47+random()*.13;
    const sign=random()<.5?-1:1;
    const variant=Math.floor(actors.length/7);
    let garmentDye;
    if(human) {
      const {coat,dyes}=outfits[profile], base=new THREE.Color(coat);
      garmentDye=new THREE.Color(dyes[variant%dyes.length]);
      garmentDye.r/=base.r;garmentDye.g/=base.g;garmentDye.b/=base.b;
    }
    actors.push({id:kind+'-'+actors.length,kind,profile,run,ox,oz,scale,garmentDye,
      build:human?.94+.12*(Math.sin(variant*5.7+profile*9.3)*.5+.5):1,
      x:ox+run.x+run.tx*position,z:oz+run.z+run.tz*position,y:scale*(human?1.52:.65),
      position,sign,pause:random()*2,turnCooldown:0,untilRest:5+random()*12,speed:(human?.75:profile===5?.79:.41)+random()*.42,
      heading:Math.atan2(sign*run.tx,sign*run.tz),phase:random()*tau,head:0,tilt:0,gait:0,
      observant:human && humans++%3!==2,looking:false});
  }
  const choose=list=>list[Math.floor(random()*list.length)];
  for(let i=0;i<28;i++) {
    const close=i===1 || i===3 || i===5;
    const run=close && foreground.length?foreground[(i+2)%foreground.length]:choose(streets[i%streets.length]);
    add(run,i%7,0,0);
  }
  // Place neighbours in the same translated road layout as the eight surrounding blocks.
  for(let tz=-1;tz<=1;tz++) for(let tx=-1;tx<=1;tx++) {
    if(!tx && !tz) continue;
    for(let i=0;i<7;i++) add(choose(runs),i,tx*(east-west),tz*(south-north));
  }
  // Soft foot contact follows each walking figure, including on overcast days.
  const side=32, texels=new Uint8Array(side*side*4);
  for(let z=0;z<side;z++) for(let x=0;x<side;x++) {
    const r2=((x+.5)/side*2-1)**2+((z+.5)/side*2-1)**2;
    const i=4*(z*side+x);
    texels[i]=texels[i+1]=texels[i+2]=255;
    texels[i+3]=255*Math.max(0,1-r2)**2;
  }
  const contactMap=new THREE.DataTexture(texels,side,side);
  contactMap.magFilter=contactMap.minFilter=THREE.LinearFilter; contactMap.needsUpdate=true;
  const contact=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:contactMap,color:0x28251f,transparent:true,opacity:.32,depthWrite:false}), actors.length);
  contact.name='neighbour-contact-shadows'; contact.frustumCulled=false; contact.count=0;
  contact.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(contact);
  const dummy=new THREE.Object3D(),frustum=new THREE.Frustum(),projection=new THREE.Matrix4(),bounds=new THREE.Sphere();
  const angles=new Float32Array(4);
  let clock=0;
  function update(dt,camera,level=5) {
    dt=Math.min(.12,Math.max(0,dt||0)); clock+=dt;
    const eye=camera.position;
    camera.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const range=44+Math.min(10,Math.max(1,level))*5;
    const detailRange=(5.5+level*1.25)*camera.projectionMatrix.elements[5];
    for (const batch of batches) batch.needsFull=false;
    let visiblePeople=0, observers=0;
    for (const actor of actors) {
      bounds.center.set(actor.x,actor.y*.57,actor.z); bounds.radius=actor.scale;
      const distance2=bounds.center.distanceToSquared(eye);
      actor.visible=distance2<=range*range && frustum.intersectsSphere(bounds);
      if (actor.visible) {
        const batch=batches[actor.profile], hysteresis=batch.mesh.geometry!==batch.distant?1.16:1;
        if (distance2<(detailRange*hysteresis*actor.scale)**2) batch.needsFull=true;
      }
      actor.looking=actor.visible && actor.observant;
      if(actor.visible && actor.profile<5) {
        visiblePeople++;
        if(actor.looking) observers++;
      }
    }
    // Keep at least one pair of eyes in a sparse shot. The baseline two in
    // three are stable individuals; fill a shortfall in stable actor order.
    let extra=Math.max(0,Math.ceil(visiblePeople/2)-observers);
    for(const {mesh} of batches) mesh.count=0;
    contact.count=0;
    for(const actor of actors) {
      const {run,profile,scale}=actor, human=profile<5;
      const ex=eye.x-actor.x,ez=eye.z-actor.z, gap=Math.hypot(ex,ez);
      const facing=Math.atan2(ex,ez);
      if(extra && actor.visible && human && !actor.looking) {actor.looking=true; extra--;}
      let routeYaw=Math.atan2(actor.sign*run.tx,actor.sign*run.tz);
      actor.turnCooldown=Math.max(0,actor.turnCooldown-dt);
      if(actor.looking && !actor.turnCooldown && Math.abs(wrap(facing-routeYaw))>1.82) {
        actor.sign=-actor.sign; routeYaw=Math.atan2(actor.sign*run.tx,actor.sign*run.tz);
        actor.pause=Math.max(actor.pause,1.25); actor.turnCooldown=5;
      }
      let walking=actor.pause<=0;
      if(walking && actor.untilRest<=0) {
        actor.pause=human?1.3+random()*5:.9+random()*2.9;
        actor.untilRest=4+random()*12; walking=false;
      }
      const turning=walking && Math.abs(wrap(routeYaw-actor.heading))>1.04;
      const room=actor.sign>0?run.length-actor.position:actor.position;
      const pace=walking && !turning ? Math.min(1,.22+room/scale,.22+actor.untilRest/.45) : 0;
      actor.gait+=(pace-actor.gait)*(1-Math.exp(-dt*(walking?5:9)));
      const stride=human?1.02:profile===5?.57:.48;
      if(walking && !turning) {
        const advance=Math.min(room,dt*actor.speed*actor.gait);
        actor.position+=advance*actor.sign;
        actor.phase=(actor.phase+tau*advance/(stride*scale*Math.sqrt(actor.build)))%tau;
        actor.untilRest-=dt;
        if(actor.position<=0 || actor.position>=run.length) {
          actor.position=THREE.MathUtils.clamp(actor.position,0,run.length);
          actor.sign=-actor.sign; actor.pause=.7+random()*2.8;
        }
      } else actor.pause=Math.max(0,actor.pause-dt);
      const targetYaw=!actor.looking?routeYaw:walking?routeYaw+THREE.MathUtils.clamp(wrap(facing-routeYaw),-.60,.60):facing;
      actor.heading+=wrap(targetYaw-actor.heading)*(1-Math.exp(-4.2*dt));
      actor.x=actor.ox+run.x+run.tx*actor.position; actor.z=actor.oz+run.z+run.tz*actor.position;
      // Off-camera neighbours retain their own routes and timings.
      if(!actor.visible) continue;
      const targetHead=actor.looking?THREE.MathUtils.clamp(wrap(facing-actor.heading),-1.14,1.14):
        Math.sin(clock*(human?.42:.84)+actor.phase)*.24;
      const aim=actor.looking?-Math.atan2(eye.y-actor.y,gap):human?.037*Math.sin(clock+actor.phase):
        (walking?.04:.27+.22*Math.sin(clock*1.7+actor.phase));
      const ease=1-Math.exp(-5*dt);
      actor.head+=wrap(targetHead-actor.head)*ease;
      actor.tilt+=(THREE.MathUtils.clamp(aim,-.54,.56)-actor.tilt)*ease;
      const {mesh,motion,frontLegs,hindLegs,dye}=batches[profile],instance=mesh.count++;
      const cycle=actor.phase/tau, gait=actor.gait;
      const stance=human?.58:.62;
      const extension=.5+.5*Math.cos((cycle-stance*.5)*tau*2);
      const pelvis=-(human?.075-.056*extension:.052-.034*extension)*gait;
      const leg=human?personLeg:foreleg, lift=human?.115:.078;
      plantFoot(angles,0,leg,cycle,stride,stance,lift,pelvis,gait);
      plantFoot(angles,2,leg,cycle+.5,stride,stance,lift,pelvis,gait);
      frontLegs.setXYZW(instance,angles[0],angles[1],angles[2],angles[3]);
      if(hindLegs) {
        const lag=profile===5?.55:.71;
        plantFoot(angles,0,hindleg,cycle+lag,stride,stance,lift,pelvis,gait);
        plantFoot(angles,2,hindleg,cycle+lag+.5,stride,stance,lift,pelvis,gait);
        hindLegs.setXYZW(instance,angles[0],angles[1],angles[2],angles[3]);
      }
      dummy.position.set(actor.x,.048+pelvis*scale,actor.z); dummy.rotation.set(0,actor.heading,0);
      dummy.scale.set(scale*actor.build,scale,scale*Math.sqrt(actor.build));dummy.updateMatrix();mesh.setMatrixAt(instance,dummy.matrix);
      if(dye) dye.setXYZ(instance,actor.garmentDye.r,actor.garmentDye.g,actor.garmentDye.b);
      dummy.position.y=.050; dummy.scale.set((human?.61:.56)*scale,1,(human?.49:1.04)*scale);
      dummy.updateMatrix();contact.setMatrixAt(contact.count++,dummy.matrix);
      const swing=Math.sin(actor.phase-tau*stance*.5)*gait;
      motion.setXYZW(instance,swing,Math.sin(clock*(human?1.58:3.3)+scale*18+profile),actor.head,actor.tilt);
    }
    for(const {mesh,motion,frontLegs,hindLegs,dye,selectDetail,needsFull} of batches) {
      mesh.visible=mesh.count>0;
      if(mesh.visible) {
        // A visible foreground neighbour retains the full silhouette for this
        // clothing batch. Distant batches keep the very same joints and gait.
        selectDetail(needsFull);
        mesh.instanceMatrix.needsUpdate=motion.needsUpdate=frontLegs.needsUpdate=true;
        if(hindLegs) hindLegs.needsUpdate=true;
        if(dye) dye.needsUpdate=true;
      }
    }
    contact.visible=contact.count>0; contact.instanceMatrix.needsUpdate=contact.visible;
  }
  return {group,actors,update};
}
