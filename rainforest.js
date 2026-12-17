/* Золотая бухта · procedural rainforest for the album room */
(() => {
  'use strict';
  window.createRainforest = function createRainforest(canvas) {
    const out = canvas.getContext('2d', {alpha:false});
    const back = document.createElement('canvas'), front = document.createElement('canvas');
    const TAU = Math.PI*2, {abs, sin, cos, pow, min, max, sqrt, exp, atan2, hypot} = Math;
    const clamp = (x,l=0,h=1)=>max(l,min(h,x)), mix=(a,b,t)=>a+(b-a)*t;
    const smooth = t => (t=clamp(t), t*t*(3-2*t));
    let g=out, W=0, H=0, S=1, D=1, sx=0, sy=0, sea=0, sw=0, narrow=false;
    let seed=1, t=0, last=0, frame=0, dead=false, visible=true, resizePending=true;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    const range=(a,b)=>a+(b-a)*rng(), pick=a=>a[Math.floor(rng()*a.length)];
    const lowMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const power=[0,0,0], target=[0,0,0], drops=[], sparks=[], ripples=[], falls=[], breeze=[];
    const cr = (r,g,b,a)=>'rgba('+r+','+g+','+b+','+clamp(a)+')';
    function stops(p,c) { c.forEach((v,i)=>p.addColorStop(i/(c.length-1),v));return p; }
    const grad=(x,y,X,Y,...c)=>stops(g.createLinearGradient(x,y,X,Y),c);
    const vertical=(y,Y,...c)=>grad(0,y,0,Y,...c);
    function glow(x,y,r,...c) {
      if(r<=0)return;
      g.fillStyle=stops(g.createRadialGradient(x,y,0,x,y,r),c);
      g.fillRect(x-r,y-r,2*r,2*r);
    }
    function fill(c){g.fillStyle=c; g.fill()}
    function stroke(c,w=1){g.strokeStyle=c;g.lineWidth=w;g.stroke()}
    function box(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
    function oval(x,y,rx,ry,c,angle=0) {
      g.beginPath(); g.ellipse(x,y,abs(rx),abs(ry),angle,0,TAU);fill(c);
    }
    function path(p) {
      g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    }
    function line(p,c,w){path(p);stroke(c,w)}
    function shape(p,c){path(p);fill(c)}
    function arc(p,c,w){g.beginPath();g.moveTo(p[0],p[1]);g.bezierCurveTo(...p.slice(2));stroke(c,w)}
    function wave(x) {return sin(x*.83)+.57*sin(2.51*x+.8)+.33*sin(5.1*x+1.4)+.14*sin(16.7*x)}
    function space(x,y,scale=1,angle=0){g.save();g.translate(x,y);if(angle)g.rotate(angle);g.scale(scale,scale)}
    function restore(){g.restore()}
    function air() {
      box(0,0,W,H,vertical(0,.61*H,'#063d53','#398092','#81c4c0','#f5cd96','#ffdb95','#f8d7a7'));
      glow(sx,sy,.43*H,'#fffbd5','#ffe2a3ce','#ffa85b42','#ffcb8700');
      // Layered translucent banks of cloud with fine, warm lower edges.
      for(let j=0;j<28;j++){
        const x=range(-.06,1.05)*W,y=range(.02,.445)*H, r=range(.02,.085)*H;
        if(abs(x-sx)<.13*W && y>.24*H)continue;
        const col=vertical(y-r,y+.15*r,'#28566d22','#ffffff26','#ffdb9721');
        g.beginPath(); g.moveTo(x-r*3,y);
        for(let i=0;i<5;i++){
          let a=x+r*(i*1.2-3);
          g.bezierCurveTo(a+.2*r,y-r*rng()*.78,a+.96*r,y-range(.14,1)*r,a+1.2*r,y-range(.025,.25)*r)
        }
        g.lineTo(x+r*3.4,y);fill(col);
        for(let k=0;k<8;k++)oval(x+r*range(-3,3),y+r*range(.02,.14),r*range(.08,1.4),range(.2,1.7),'#fff3ca29')
      }
      glow(sx,sy,H*.157,'#fffeda','#ffe6abaf','#ffbe7300');
      oval(sx,sy,S*.058,S*.058,'#fffeda');
      for(let i=0;i<120;i++){
        const y=sy+range(-.04,.157)*H;
        oval(sx+range(-.46,.46)*H,y,H*range(.002,.12),range(.14,1),'#fff3d330')
      }
    }
    function ocean() {
      box(0,sea,W,H-sea,vertical(sea,H,'#a5cfb5','#38999b','#106a79','#084856','#072732'));
      const r=.21*W;
      box(sx-r,sea,r*2,H-sea,grad(sx-r,0,sx+r,0,'#ffb66600','#ffbf7035','#ffcf7cbe','#ffbd6933','#ffba6900'));
      for(let j=0;j<14;j++){
        let a=range(.002,.045)*W;
        shape([sx+range(-.016,.016)*W,sea,sx+range(-a,a)*2,H,sx+range(-a,a)*3,H],
              vertical(sea,H,'#ffe99945','#ffce6900'));
      }
      for(let i=0;i<4250;i++){
        const v=pow(rng(),1.42),y=sea+(H-sea)*v,x=rng()*W;
        const shine=abs(x-sx+sin(v*23)*S*.018)<(.018+v*.08)*W*range(.05,1.8);
        oval(x,y,(.001+.021*v)*W*range(.1,1.65),(.23+v*1.12)*range(.48,1.35),
          shine?pick(['#ffebae96','#fff6beef','#ffd57e81']):pick(['#ddffd538','#06394b27','#c2ebcc41','#ffd79824']));
      }
      for(let i=0;i<110;i++)ripples.push([rng(),rng(),range(.5,1.7),range(0,TAU)]);
    }
    function ridge(points,base,tones,amount,noise,flip=false) {
      // Draw a fractured mountain face in receding planes.
      space(0,0); if(flip){g.translate(W,0);g.scale(-1,1)}
      const edge=[], yy=base*H;
      for(let k=0;k<points.length-2;k+=2){
        let n=max(1,Math.floor((points[k+2]-points[k])*W/2));
        for(let j=0;j<n;j++){
          let a=j/n,x=mix(points[k],points[k+2],a)*W;
          let y=min(yy,H*mix(points[k+1],points[k+3],a)+noise*S*(wave(x/S*115+base*17)+range(-.4,.4)));
          edge.push(x,y)
        }
      }
      const end=edge[edge.length-2];
      path([...edge,end,yy,edge[0],yy]);fill(vertical(min(...points.filter((_,i)=>i%2))*H,yy,tones[0],tones[1]));g.clip();
      for(let j=0;j<amount;j++){
        let i=Math.floor(rng()*edge.length/2)*2,x=edge[i],y=edge[i+1], h=yy-y;
        const width=range(.007,.062)*W,dx=range(-.025,.075)*W;
        const lit=edge[min(edge.length-1,i+15)]>y;
        const shade=lit?tones[2]:tones[3];
        let verts=[x,y-8,x+width*.52,y-5,x+width*.51+dx*.38,y+h*.33,x+dx+width*.14,yy,x+dx-width*.52,yy];
        for(let m=6;m>=0;m--){
          let a=m/7;
          verts.push(x+dx*a+width*range(-.64,.06),y+h*a)
        }
        shape(verts,shade)
      }
      for(let i=0;i<amount*4;i++){
        let j=Math.floor(rng()*edge.length/2)*2,x=edge[j],y=mix(edge[j+1],yy,pow(rng(),1.5));
        oval(x,y,range(.001,.017)*S,range(.001,.005)*S,pick([tones[3],tones[2]]),range(-.4,.4))
      }
      box(0,yy-H*.12,W,H*.12,vertical(yy-H*.12,yy,'#eaffdc00',tones[4]));
      restore();
      if(base>.55) {
        const a=flip?W-end:0;
        for(let i=0;i<100;i++)
          oval(a+rng()*end,yy+pow(rng(),2)*.028*S,range(.002,.04)*S,range(.2,1.6),'#1347534c');
        oval(a+end*.5,yy,end*.5,1.3,'#cef9d682')
      }
    }
    function waterfall(x,y,h,w) {
      x*=W;y*=H;h*=H;w*=S;
      falls.push([x,y,h,w]);
      for(let j=0;j<11;j++){
        let a=x+range(-.5,.5)*w;
        arc([a,y+range(-.1,.06)*w,a+w*.03,y+h*.12,a-w*.32,y+h*.7,a+w*range(-.2,.3),y+h],
            vertical(y,y+h,'#98dfcc50','#e7ffe89a','#d2f3dd1e'),w*range(.025,.29));
      }
      glow(x,y+h,3*w,'#cbfff094','#d8ffd500');
    }
    function islands() {
      ridge([-.01,.39,.2,.29,.26,.33,.31,.294,.347,.35,.365,.36,.404,.32,.418,.32,.48,.437,.506,.414,.56,.52,.62,.535,.656,.48,.686,.474,.71,.43,.75,.431,.9,.244,1.01,.4],
        .546,['#638f90','#f7d99d','#ffeaaa24','#355c701e','#fff0ba55'],96,.0038);
      ridge([-.02,.415,.088,.29,.23,.26,.28,.315,.345,.216,.373,.225,.386,.30,.404,.33,.421,.38,.451,.402,.466,.448,.473,.44,.49,.5,.518,.515,.54,.546],
        .55,['#347785','#98c3ae','#ffe7a725','#11425b1b','#d5edbf93'],68,.0054);
      ridge([-.01,.259,.09,.275,.16,.29,.207,.258,.225,.276,.239,.31,.263,.335,.288,.409,.313,.418,.323,.4,.34,.422,.349,.471,.384,.517,.433,.548],
        .551,['#416d7a','#98bb9e','#ffe89829','#06374c20','#ffd89164'],64,.0045,true);
      ridge([-.02,.237,.139,.312,.202,.392,.264,.337,.309,.371,.317,.412,.322,.456,.366,.49,.383,.489,.396,.464,.415,.463,.423,.483,.449,.516,.485,.54,.493,.564],
        .571,['#125467','#48928e','#c5f6b529','#032e4c28','#bce6c78a'],60,.005);
      ridge([-.01,.347,.08,.349,.129,.421,.185,.348,.2,.359,.23,.386,.244,.44,.28,.473,.289,.46,.306,.47,.322,.538,.354,.539,.381,.564],
        .573,['#235568','#54918c','#e4ec9930','#12384c2a','#a7d6ba74'],70,.0044,true);
      waterfall(.297,.393,.165,.011);
      waterfall(.301,.395,.158,.005);
      waterfall(.757,.44,.12,.007);
      for(let i=0;i<7;i++){
        let x=range(.42,.7)*W;
        shape([sx,sy,x+W*.025,sea+.12*H,x+range(.04,.18)*W,sea+.12*H],
            vertical(sy,sea+.08*H,'#fff8cb16','#ffef9800'));
      }
    }

    const jungle=[
      ['#0d4351','#2c7973','#427f78','#bbd58c'],
      ['#062b38','#11534f','#298171','#9bbd68'],
      ['#03202a','#0d3d40','#176152','#82af56'],
      ['#01151e','#032933','#0b463e','#548454'],
      ['#00121a','#021e27','#083439','#31705b']
    ];
    function palm(x,y,h,lean,l,plane) {
      // Arching coconut leaves. Individual pinnules bend under the weight of rain.
      const col=jungle[plane],xx=x+lean*h,yy=y-h;
      const trunk=(u,d)=>[x+lean*h*(u*u*.65+u*.35)+h*d*(1.6-.8*u),y-u*h];
      let p=[],q=[];
      for(let j=0;j<=16;j++){p.push(...trunk(j/16,-.019));q.unshift(...trunk(j/16,.019))}
      shape([...p,...q],col[0]);
      line(q,col[2],.004*h);
      for(let j=0;j<20;j++)line([...trunk(j/20,-.014),...trunk(j/20+.013,.018)],col[2]+'66',h*.006);
      let count=plane===0?8:13;
      for(let j=0;j<count;j++){
        let angle=TAU*(j+.25)/count, dx=(cos(angle)+.07)*l, dy=(sin(angle)*.55+.16)*l;
        let bend=(abs(cos(angle))*.25+.16)*l;
        const frond=(v)=>[xx+dx*v,yy+dy*v-4*v*(1-v)*bend];
        const pts=[];
        for(let b=0;b<=12;b++)pts.push(...frond(b/12));
        const shade=pick([col[0],col[0],col[1],col[2]]);
        line(pts,shade,max(.5,l*.013));
        let n=plane===0?15:31;
        for(let sign of [-1,1]){
          for(let k=0;k<n;k++){
            let v=.08+k*.85/n+range(0,.01);
            let [a,b]=frond(v), [c,d]=frond(v+.048);
            let reach=pow(sin(Math.PI*v),.58)*range(.69,1.12);
            let tx=a+(.11*dx+.055*l*sign)*reach+.07*dx;
            let ty=b+(sign<0 ? .119:.258)*l*reach+.046*l;
            let ax=mix(a,tx,.6), ay=mix(b,ty,.28);
            g.beginPath();g.moveTo(a,b);g.quadraticCurveTo(ax,ay,tx,ty);g.quadraticCurveTo(ax+(c-a)*.86,ay+(d-b)*.64,c,d);
            fill(rng()<.13?col[1]:shade)
          }
        }
        if(j%3===0)line(pts,col[3]+'78',max(.36,l*.0033));
      }
    }
    function crown(x,y,r,plane) {
      const col=jungle[plane];
      oval(x,y,r,r*.75,col[0]);
      for(let j=0;j<16;j++){
        let a=range(3.14,6.32),rr=range(.5,1.04)*r,b=range(.19,.42)*r;
        const cx=x+cos(a)*rr,cy=y+sin(a)*rr*.65;
        oval(cx,cy,b,b*.89,col[0]);
        for(let k=0;k<6;k++){
          let f=range(3,6.3);
          oval(cx+b*.8*cos(f),cy+b*.74*sin(f),b*range(.17,.61),b*.24,
               pick([col[0],col[1],col[1],col[2]]),f)
        }
      }
      for(let j=0;j<30;j++){
        let a=range(3.65,6.09),b=range(.13,1.12)*r;
        oval(x+b*cos(a),y+b*.7*sin(a),.12*r,.036*r,pick([col[1],col[2],col[3]+'77']),a*.7)
      }
    }
    function forest(flip) {
      seed=flip?90312:5081;
      space(0,0);
      if(flip){g.translate(W,0);g.scale(-1,1)}
      for(let plane=0;plane<3;plane++){
        const w=(.38-.043*plane)*W,h=(flip ? .608:.576)+plane*.091;
        let p=[-10,H,-10,.295*H];
        for(let i=0;i<34;i++){
          let a=i/33,b=h-.265*(1-a)+.028*wave(a*8+plane);
          p.push(w*a,H*b)
        }
        const edge=w+.08*S;
        for(let j=0;j<=16;j++){
          let a=j/16;
          p.push(w+.08*S*pow(a,.76)+wave(a*8)*S*.007,(h+.081*a)*H)
        }
        p.push(-10,(h+.096)*H);
        shape(p,jungle[plane][0]);
        for(let i=0;i<26;i++){
          let a=i/25, b=h-.26*(1-a)+.028*wave(a*8+plane);
          crown(w*a,H*b,S*range(.019,.059),plane);
        }
        if(!plane){
          for(let j=0;j<8;j++){
            let x=(.29+j*.012)*W;
            palm(x,H*(h+(j-2)*.012),S*range(.04,.087),range(-.28,.45),range(.023,.055)*S,0)
          }
        }
        for(let i=0;i<8;i++){
          let a=i/8;
          crown(w+.078*S*a,H*(h+.068*a),S*range(.008,.028),plane)
        }
        oval(edge*.64,H*(h+.082),edge*.373,1.4,'#86cca975');
        for(let q=0;q<66;q++){
          let x=edge*range(.52,1);
          oval(x,H*(h+.083)+rng()**2*.049*S,range(.002,.021)*S,range(.23,1.45),pick(['#194c6091','#95cca238','#17435366']))
        }
      }
      if(!narrow) {
        palm(W*.126,H*.57,S*.345,.32,S*.158,1);
        palm(W*.193,H*.604,S*.304,.29,S*.137,1);
      }
      palm(W*.07,H*.63,S*(flip ? .315:.43),.17,S*.157,2);
      palm(W*.12,H*.63,S*.29,.37,S*.12,2);
      palm(W*.145,H*.612,S*.224,.36,S*.098,2);
      restore();
    }
    // Broad leaves with torn edges, layered veins and a strip of light along the spine.
    function leaf(x,y,l,w,angle,plane,cut=false) {
      space(x,y,l,angle);
      const palette=jungle[plane], curv=range(-.12,.13),flip=rng()>.5?1:-1;
      const bow=a=>4*a*(1-a)*curv;
      const edge=(a,d)=>bow(a)+d*pow(max(0,sin(pow(a,.82)*Math.PI)),.78)*w;
      for(let d of [-1,1]){
        const face=d===flip, p=[];
        for(let i=0;i<=24;i++)p.push(i/24,bow(i/24));
        for(let i=24;i>=0;i--){
          let a=i/24;
          p.push(a,edge(a,d)*range(.98,1.02));
          if(cut && i%3===0 && i!==0 && i!==24 && rng()>.16)
            p.push(a-.114,edge(a-.114,d*range(.14,.66)),a-.03,edge(a-.03,d*.88))
        }
        shape(p,grad(0,0,.8,w*d,palette[0],palette[face?2:1],palette[face?1:0]));
        if(l>26){
          g.save();g.clip();
          for(let i=1;i<13;i++){
            let a=i/14;
            g.beginPath();g.moveTo(a-.13,bow(a-.13));
            g.quadraticCurveTo(a,bow(a)+w*d*.67,a+.24,edge(a+.24,d));
            stroke(palette[3]+(face?'53':'30'),.0032)
          }
          if(l>82){
            for(let k=0;k<15;k++){
              let a=rng(),b=edge(a,d*rng());
              oval(a,b,range(.001,.012),.002,palette[3]+'68',-.1)
            }
            if(face && l>125 && sin(x*y+angle)>.12){
              let a=.39+.18*sin(14*angle),b=edge(a,d*.49);
              oval(a,b,.021,.014,'#011e2895',.29);
              oval(a,b,.017,.012,'#8dc6a440',.29);
              oval(a-.008,b-.006,.007,.003,'#e1fff49f',-.41);
              oval(a+.021,b+.023,.006,.004,'#caf8e46f',.4)
            }
          }
          restore();
        }
      }
      g.beginPath();g.moveTo(-.035,0);g.quadraticCurveTo(.47,curv*2,1,0);stroke(palette[3]+'a2',.0053);
      restore();
    }
    function banana(x,y,l,plane,n,angle) {
      for(let i=0;i<n;i++){
        leaf(x,y,l*range(.56,1.13),range(.124,.226),angle+range(-1.36,1.36),plane,rng()>.33);
      }
    }
    function fern(x,y,l,a,plane) {
      space(x,y,1,a);
      arc([0,0,.45*l,-.14*l,.69*l,-.16*l,l,.035*l],jungle[plane][2],.009*l);
      for(let i=0;i<12;i++){
        const b=i/12,q=.19*l*(.5+.7*sin(.4+2.6*b))*(1-b*.59);
        for(let d of [-1,1])
          leaf(l*b,l*(-.104*sin(b*3.14)+b*.034),q,.141,d*(1.02-.6*b)-.2+.65*b,plane)
      }
      restore()
    }
    function flower(x,y,l,a) {
      space(x,y,l,a);
      arc([0,0,.031,-.28,-.078,-.54,.088,-1],'#458253',.035);
      for(let k=0;k<7;k++){
        let s=k%2?-1:1;
        space(.06*k*k/36,-.18-k*.114,1-k*.062);g.scale(s,1);
        g.beginPath();g.moveTo(0,.06);g.quadraticCurveTo(.12,.08,.277,-.259);
        g.quadraticCurveTo(.18,-.116,0,-.076);fill(grad(0,0,.25,-.2,'#962d29','#ef6435','#ffc665'));
        arc([0,-.046,.125,-.072,.19,-.142,.21,-.174],'#ffac4e',.015);
        restore()
      }
      restore();
    }
    function rope(x,y,cx,cy,dx,dy,w,plane,leaves) {
      const palette=jungle[plane];
      let p=[];
      for(let i=0;i<=36;i++){
        const a=i/36, xx=(1-a)**2*x+2*a*(1-a)*cx+a*a*dx, yy=(1-a)**2*y+2*a*(1-a)*cy+a*a*dy;
        p.push(xx+sin(i*.28)*w,yy);
      }
      line(p,palette[0],w*1.52);line(p,palette[2],w*.45);
      if(leaves)for(let i=0;i<72;i+=4){
        if(rng()<.36)continue;
        leaf(p[i],p[i+1],range(.012,.053)*S,.24,atan2(p[i+3]-p[i+1],p[i+2]-p[i])+range(-1.27,1.27),plane);
      }
    }
    function side(flip) {g.save();if(flip){g.translate(W,0);g.scale(-1,1)}}
    const branchY=(a,right)=>H*((right ? .673:.611)-.026*sin((a-.08)*10)+.026*sin(a*7.9)+(a-.18)*.048)-
        clamp((495-H)/135)*(right ? .062:.04)*H;
    function branch(right) {
      seed=right?9133:66620;
      side(right);
      const reach=right ? .378:.441;
      const make=(a,b)=>[a*W,branchY(a,right)+b*S*(.008+.1*(1-a/reach))];
      let top=[], bottom=[];
      for(let i=0;i<=97;i++){
        let a=reach*i/97;
        top.push(...make(a,range(0,.035)));bottom.unshift(...make(a,range(.83,1.15)))
      }
      shape([...top,...bottom],vertical(H*.57,H*.74,'#434329','#1c2523','#082028'));
      g.save();g.clip();
      for(let i=0;i<125;i++){
        let a=rng()*reach,b=rng(),p=[];
        for(let j=0;j<10;j++)p.push(...make(a+j*.006,b+wave(j*.54+i)*.04));
        line(p,pick(['#090f1d8f','#77673e5d','#27372c']),range(.3,2.4));
      }
      restore();
      line(top,'#868440',S*.005);
      for(let i=0;i<238;i++){
        let a=rng()*reach,[x,y]=make(a,range(-.043,.08)),len=S*range(.0008,.011);
        oval(x,y,len,len*.45,pick(['#819442','#526332','#558044','#2a503a','#abb55a']),range(-.75,.65));
        if(i%11===0)for(let k=0;k<6;k++)oval(x,y-.51*len,len*.11,len*.84,'#819d4f',range(-1.1,1));
      }
      for(let i=0;i<4;i++){
        let a=range(.15,reach-.01),[x,y]=make(a,.82);
        rope(x,y,x+range(-.04,.04)*S,y+.06*S,x-.022*S,y+range(.025,.19)*S,.0019*S,2,true)
      }
      const [x,y]=make(reach-.012,.61);
      arc([x-.02*W,y,x+.044*S,y+.01*S,x+.078*S,y-.043*S,x+.084*S,y-.081*S],'#233328',S*.006);
      leaf(x+.07*S,y-.038*S,.066*S,.2,-.55,2);leaf(x+.078*S,y-.06*S,.041*S,.24,-2.16,2);
      fern(x,y,.131*S,.625,2);
      banana(x-.058*S,y+.054*S,.098*S,2,5,.9);
      restore()
    }
    function border(right) {
      seed=right?96151:21880;
      side(right);
      // A trunk in front of the walking route acts as a natural hiding place.
      let tx=u=>(.072+.035*sin(6.6*u-2.85))*W;
      let tw=u=>(.072+.031*u+.024*sin(u*4))*W;
      let p=[],q=[];
      for(let i=-1;i<65;i++) {
        const a=i/64;
        p.push(tx(a)+tw(a),a*H); q.unshift(tx(a)-tw(a),a*H)
      }
      shape([...p,...q],grad(0,0,W*.147,H*.01,'#031721','#172822','#4b4931'));
      g.save();g.clip();
      for(let j=0;j<260;j++) {
        let a=range(-.06,.99),b=range(-.8,1),p=[];
        for(let k=0;k<18;k++){
          const u=a+k*.015;
          p.push(tx(u)+tw(u)*(b+.052*wave(u*18+b*3.5)),u*H);
        }
        line(p,pick(['#060e1e56','#73833749','#092727ae','#040f1996','#8c633642']),range(.5,.008*S))
      }
      restore();
      line(p,'#9b964455',.003*S);
      rope(W*.07,0,W*.226,.223*H,W*.079,.53*H,.012*S,3,true);
      rope(W*.153,.28*H,W*.031,.56*H,W*.185,.81*H,.006*S,2,true);
      rope(W*.135,.37*H,W*.18,.462*H,W*.18,.75*H,.0023*S,2,true);
      for(let k=0;k<7;k++){
        let y=range(.03,.94),x=tx(y)+tw(y)*range(.12,.74);
        banana(x,y*H,S*range(.08,.174),pick([2,3]),7,-.4)
      }
      banana(.091*W,H*(right ? .71:.64),S*.154,2,10,-.27);
      fern(.084*W,H*(right ? .79:.69),.176*S,.42,2);
      flower(.108*W,H*(right ? .79:.667),.122*S,.47);
      if(!right)flower(.145*W,H*.798,.083*S,.29);
      // Palms and backlit foliage surrounding the picture.
      for(let j=0;j<13;j++){
        let x=range(0,.43);
        crown(x*W,(.1+.05*sin(13*x)-x*.24)*H,S*range(.049,.13),3)
      }
      for(let j=0;j<6;j++){
        let x=range(.09,.43),h=range(.15,.43)-.16*x;
        rope(W*x,0,W*x+range(-.06,.06)*W,H*h,W*x+range(-.1,.12)*W,H*range(-.025,.002),range(.0017,.008)*S,3,j%2===0)
      }
      for(let i=0;i<5;i++){
        let x=(.042+.073*i)*W;
        banana(x,H*(.089-.036*i),S*range(.128,.229),pick([2,3,4]),7,.74)
      }
      leaf(.053*W,-.026*H,.392*S,.156,.99,3,true);
      for(let j=0;j<20;j++){
        const a=range(.0,.48);
        crown(a*W,(.827+.21*a+sin(a*14)*.033)*H,S*range(.069,.14),3)
      }
      for(let k=0;k<10;k++){
        const x=range(-.07,.42);
        banana(x*W,H*(.847+x*.273),S*range(.167,.271),pick([2,3,4]),6,-.77)
      }
      fern(.223*W,.858*H,.225*S,-.54,2);
      banana(W*.134,H*.94,.258*S,3,9,-.42);
      banana(W*.074,H*.964,.376*S,4,8,-.81);
      banana(-.025*W,H*.536,.211*S,4,6,.22);
      restore();
    }
    function compose() {
      seed=743; ripples.length=falls.length=drops.length=sparks.length=breeze.length=0;
      g=back.getContext('2d',{alpha:false});
      g.setTransform(D,0,0,D,0,0);g.lineCap='round';g.lineJoin='round';
      air(); ocean();islands();forest(true);forest(false);
      for(let side of [-1,1]){
        let x=side<0 ? .25:.76;
        rope(x*W,-.04*H,(x-.03*side)*W,.59*H,(x+.155*side)*W,-.018*H,S*.003,2,true);
      }
      branch(false);branch(true);
      g=front.getContext('2d');g.setTransform(D,0,0,D,0,0);g.lineCap='round';g.lineJoin='round';
      border(true);border(false);
      box(0,0,W,H,vertical(H-max(.264*H,170),H,'#04151900','#02141b88','#010a0ffb'));
      box(0,0,W,H,vertical(0,H*.275,'#010d1682','#05202b00'));
      box(0,0,W,H,grad(0,0,W,0,'#0008127a','#001b2200','#06202700','#001b2200','#0008127a'));
      // Grain is baked once into the illustration rather than regenerated every frame.
      const tile=document.createElement('canvas');tile.width=tile.height=192;
      let tc=tile.getContext('2d'),im=tc.createImageData(192,192);
      for(let i=0;i<im.data.length;i+=4){
        let v=rng()<.45?235:10;
        im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=rng()*10;
      }
      tc.putImageData(im,0,0);box(0,0,W,H,g.createPattern(tile,'repeat'));
      for(let i=0;i<min(460,Math.floor(W*H/2350)+100);i++)
        drops.push([rng(),rng(),range(.4,1.38),rng()]);
      for(let i=0;i<42;i++)
        sparks.push([i%2 ? .15+.24*rng():.63+.25*rng(),range(.35,.871),rng()*TAU,rng()]);
      // Small foliage sprites rotate about their stems.
      for(let k=0;k<12;k++){
        let b=document.createElement('canvas'),s=S*(.136+.026*(k%4));
        b.width=b.height=Math.ceil(s*2.35*D);g=b.getContext('2d');g.scale(D,D);g.translate(1.175*s,1.175*s);
        banana(0,0,s,k%3+2,4,0);
        const j=k%6;let x=[.072,.093,.179,.174,.283,.033][j], y=[.516,.817,.075,.916,.041,.273][j];
        breeze.push([b,k>=6?(1-x)*W:x*W,y*H,s,(k>=6?Math.PI:0)+(j%2?-.46:.4)*(k>=6?-1:1)])
      }
      g=out;g.lineCap='round';g.lineJoin='round';
    }

    const coats=[
      ['#291b1c','#532e24','#934c2b','#da8440','#ffc773','#ffe2a8','#271b1e'],
      ['#251820','#43202a','#753921','#b5662b','#ffad54','#ffdd97','#351d22'],
      ['#221821','#653028','#a74e26','#eb863d','#ffd377','#fff1c1','#331b21']
    ];
    // Capuchins. Joint coordinates are in units of seated height.
    function bone(x,y,X,Y,r,R,c,fur,side=1) {
      let h=hypot(X-x,Y-y), a=atan2(Y-y,X-x);
      space(x,y,1,a);
      g.beginPath();g.moveTo(0,-r);
      g.quadraticCurveTo(h*.58,-(r+R)*.61,h,-R);
      g.arc(h,0,R,-Math.PI/2,Math.PI/2);
      g.quadraticCurveTo(h*.63,(r+R)*.49,0,r);
      g.arc(0,0,r,Math.PI/2,1.5*Math.PI);
      fill(grad(0,-r*side,0,r*side,c[2],c[1],c[0]));
      if(fur){
        for(let i=0;i<9;i++){
          const u=.085+i*.076,v=h*u,f=mix(r,R,u);
          shape([v,-f*.8,v+.043,-f*(1.042+.106*sin(i*31)),v+.036,-f*.912],c[2]+'9c');
        }
        arc([0,-r*.92,h*.27,-r*1.14,h*.78,-R*1.04,h,-R*.89],c[3]+'b3',.0053);
        arc([h*.02,-r*.686,h*.26,-r*.93,h*.45,-r*.76,h*.56,-R*.85],c[3]+'69',.004)
      }
      restore();
    }
    function hand(x,y,a,c,grip=false) {
      space(x,y,1,a);
      oval(.017,0,.053,.034,c[0]);
      oval(.013,-.012,.045,.02,c[1]);
      for(let j=0;j<4;j++) {
        const d=j*.014-.008,k=.062-j*.004;
        arc([d,-.005,d+k,-.002,d+k,.023,d+k*(grip ? .42:.95),.038],c[0],.014);
        arc([d,-.005,d+k,-.002,d+k,.023,d+k*(grip ? .42:.95),.035],c[2],.006);
      }
      oval(.035,-.02,.024,.012,c[2],.51);
      restore()
    }
    function limb(x,y,p,q,X,Y,c,leg,far,grip=false,angle=0) {
      const col=far?[c[0],c[0],c[1],c[2]]:c;
      bone(x,y,p,q,leg ? .136:.088,leg ? .083:.057,col,!far,leg?1:-1);
      bone(p,q,X,Y,leg ? .069:.056,.034,col,!far);
      hand(X,Y,angle,col,grip)
    }
    function face(x,y,c,look,tilt,blink,alert,gaze,up,smile) {
      space(x,y,1,tilt);
      for(let side of [-1,1]){
        const xx=.226*side-look*.026;
        oval(xx,.011,.063,.071,c[1]);
        oval(xx,.004,.058,.061,c[4]);
        oval(xx,.01,.044,.047,'#a85b3e');
        oval(xx-side*.006,.019,.027,.031,c[1]);
        oval(xx+side*.015,.014,.017,.024,'#dc8853');
      }
      oval(0,-.013,.231,.225,grad(-.11,-.19,.12,.17,c[3],c[1],c[0]));
      // Feathered sides of the cowl.
      for(let d of [-1,1]){
        for(let i=0;i<9;i++){
          const a=i/10,xx=d*(.177+.033*sin(Math.PI*a)),yy=-.071+.205*a;
          shape([xx*.84,yy-.079,xx+d*(.011+.012*sin(i*3)),yy+.036,xx*.78,yy+.073],i%3?c[3]:c[4])
        }
      }
      oval(.004,.043,.202,.171,vertical(-.14,.206,c[5],c[4],c[3]));
      oval(look*.017,.083,.162,.13,c[5]);
      // Dark cap and swept tufts.
      const k=look*.054;
      g.beginPath();g.moveTo(-.214,-.023);
      g.bezierCurveTo(-.249,-.21,-.073,-.264,.052,-.235);
      g.quadraticCurveTo(.198,-.236,.222,-.025);
      g.bezierCurveTo(.132,-.118,.088+k,-.137,k,-.069);
      g.bezierCurveTo(k-.033,-.124,-.137,-.129,-.214,-.023);
      fill(vertical(-.232,-.077,c[1],c[6]));
      for(let i=0;i<5;i++){
        let xx=(i-2)*.034;
        shape([xx-.051,-.198,xx-.044,-.241-.033*sin(i*.88),xx+.046,-.216],c[6]);
        arc([xx-.041,-.24-.033*sin(i*.88),xx-.024,-.231,xx+.017,-.221,xx+.021,-.207],c[3],.004)
      }
      arc([-.211,-.096,-.189,-.186,-.154,-.216,-.097,-.224],c[4],.011);
      g.translate(k,0);
      for(let d of [-1,1]){
        const xx=d*(.087-abs(look)*.008),yy=.013+.006*d*look;
        const size=1-.118*look*d;
        space(xx,yy,size,-.08*d);
        oval(0,-.005,.09,.092,c[5]);
        oval(.001,.012,.069,.061,'#9b5938');
        oval(.001,.005,.066,.059,'#65372c');
        oval(.001,.009,.058,.05,'#371f20');
        if(blink>.11) {
          space(0,.01,1);g.scale(1,blink);
          oval(0,0,.053,.045,'#ffdea4');
          const ix=.012*clamp(look+gaze,-1,1),iy=.005*sin(t*1.7)+.001+up*.012;
          oval(ix,iy,.043,.046,'#361c1d');
          oval(ix,iy+.008,.035,.034,'#a4642a');
          oval(ix,iy-.003,.03,.036,'#100f17');
          oval(ix-.015,iy-.019,.012,.012,'#fffedd');
          oval(ix+.014,iy+.015,.006,.005,'#ffe9b5');
          restore();
        }else arc([-.045,.008,-.014,.024,.015,.023,.05,.01],c[0],.014);
        const brow=-.057-.024*alert;
        arc([-.05*d,brow,.001,brow-.026,.054*d,brow-.014,.058*d,brow+.002],c[1],.012);
        restore()
      }
      oval(.008*look,.117,.109,.081,'#af643e');
      oval(.011*look,.11,.105,.076,vertical(.046,.18,'#ffce87','#dd9061'));
      oval(.012*look,.088,.057,.033,'#763f34');
      oval(.012*look,.082,.046,.023,'#4e2a29');
      for(let d of [-1,1])oval(.012*look+.023*d,.086,.011,.008,'#150f16',-.6*d);

      arc([-.05,.132,-.02,.156,.026,.153,.065,.123],c[1],.009);
      if(smile>.03) {
        oval(.005,.145,.041*smile,.019*smile,c[0]);
        oval(.008,.145+.012*smile,.026*smile,.007*smile,'#dd7356');
      }
      oval(0,.159+.012*smile,.024,.0036,'#ffe0a6');
      restore()
    }
    function torso(x,y,X,Y,c) {
      const h=hypot(X-x,Y-y);
      space(x,y,1,atan2(Y-y,X-x)+Math.PI/2);
      oval(0,-.4*h,.18,.61*h+.081,grad(-.17,0,.17,0,c[0],c[2],c[3]));
      oval(.081,-.53*h,.117,h*.55+.003,grad(0,0,.2,-h,c[2],c[4],c[5]),.1);
      for(let j=0;j<17;j++){
        const a=j/17,d=.069+.081*sin(a*3.1)+.022*cos(j*20),v=-a*h;
        arc([d-.031,v-.023,d-.023,v-.024,d-.002,v+.011,d,v+.037],c[5]+'73',.005);
      }
      oval(.036,-h-.045,.184,.131,vertical(-h-.112,-h+.069,c[5],c[3]));
      restore()
    }
    function tail(x,y,c,a,moving,hanging) {
      // The tip trails the base and curls more tightly when gripping the rope.
      let points=[];
      const bend=sin(a)*.12, reach=moving*.44;
      const cp=hanging?
        [[x,y],[-.43,y+.342],[-.702,-.22],[-.512,-.41],[-.317,-.574],[-.196,-.27],[-.362,-.261]]:
        [[x,y],[x-.432,y-.24+reach*.44],[x-.738-reach,.362-reach],[x-.532-reach,.544-reach],
         [x-.249-reach,.793-reach],[x-.116-reach,.313-reach],[x-.296-reach,.369-reach]];
      function curve(start,u){
        let s=1-u,d=[s*s*s,3*u*s*s,3*u*u*s,u*u*u],xx=0,yy=0;
        for(let i=0;i<4;i++){xx+=cp[i+start][0]*d[i];yy+=cp[i+start][1]*d[i]}
        let q=(start/3+u)*.5;
        points.push(xx+q*(bend+.068*sin(a*1.9-q*3.1)),yy+q*.087*cos(a*.76-q*2.9))
      }
      for(let j=0;j<2;j++)for(let i=j;i<=22;i++)curve(j*3,i/22);
      const top=[],bottom=[],lit=[],edge=[];
      for(let j=0;j<points.length;j+=2){
        const ai=max(0,j-2),bi=min(points.length-2,j+2),x=points[j],y=points[j+1];
        const q=atan2(points[bi+1]-points[ai+1],points[bi]-points[ai]);
        const r=.052-.026*j/points.length,bx=r*sin(q),by=-r*cos(q);
        top.push(x+bx,y+by);bottom.unshift(x-bx,y-by);
        lit.push(x-.44*bx,y-.44*by);edge.push(x-.95*bx,y-.95*by)
      }
      shape([...top,...bottom],grad(points[0],points[1],points[points.length-2],points[points.length-1],c[2],c[1],c[0]));
      oval(points[points.length-2],points[points.length-1],.027,.027,c[0]);
      line(top,c[0],.006);
      line(lit,c[2]+'c3',.014);
      line(edge,c[4]+'ba',.008)
    }
    const pointer={x:-1,y:-1,until:-1};
    const actors=[
      {x:.292,goal:.292,delay:1.75,speed:0,gait:0,run:0,turn:1,size:1.03},
      {x:.289,goal:.289,delay:3.85,speed:0,gait:0,run:0,turn:1,size:.966},
      {rise:0,size:.89}
    ].map((v,i)=>({...v,i,hide:0,alert:0,hx:-1,hy:-1,hr:0}));
    const ease=(a,b,k,dt)=>mix(a,b,1-exp(-k*dt));
    function eyes(m) {
      const phase=t+m.i*14.77;
      const glance=clamp(sin(phase*.93)+.81*sin(phase*1.42),-1,1);
      const flash=.5+.5*cos(.88*phase);
      const dx=(pointer.x-m.hx)*(m.i===1?-1:1),dy=pointer.y-m.hy;
      const focus=smooth(3.2-hypot(dx,dy)/m.hr)*smooth((pointer.until-t)*1.8);
      const turn=clamp(dx/(1.3*m.hr),-1,1)*focus;
      const up=clamp(dy/(1.3*m.hr),-1,1)*focus;
      const blink=1-max(pow(abs(cos(phase*.857+.41)),600),pow(abs(cos(phase*.633+.32)),1200));
      return [glance*.6*(1-focus)+.22+.66*turn, .102*glance-.071*m.alert+.035*sin(phase*2.2)+up*.082,
              blink,m.alert+.28*flash+.39*focus,.5*sin(phase*3.4)+turn,up,smooth((cos(.826*phase+1.79)-.854)*7)]
    }
    function walker(m,dt) {
      const right=m.i===1,c=coats[m.i], unit=m.size*sw;
      const away=m.hide>t;
      if(away){
        m.goal=.031;m.delay=-1;
      }else if(m.goal<.12||t>=m.delay&&abs(m.goal-m.x)<.001){
        m.goal=m.goal<.12?range(.267,.312):m.x>.293?range(.244,.27):range(.302,right ? .314:.381);
        m.delay=t+range(3.55,7.23)
      }
      const dist=m.goal-m.x, vel=(away ? .63:.111)*(narrow?1.26:1);
      m.speed=ease(m.speed,clamp(dist*(away?13:5.7),-vel,vel),away?14:7.8,dt);
      const old=m.x;
      m.x+=clamp(m.speed*dt,-abs(dist),abs(dist));
      m.gait+=abs(m.x-old)*W/(unit*.724);
      m.run=ease(m.run,clamp(abs(m.speed)*12),11,dt);
      m.alert=ease(m.alert,away?1:0,8.5,dt);
      m.turn=ease(m.turn,m.speed<-.022?-1:m.speed>.018?1:m.run<.081?1:m.turn,10.8,dt);
      let moving=smooth(m.run), turn=m.turn,phase=t*1.89+4.19*m.i;
      const dy=.031*moving*cos(m.gait*TAU*2)+.012*sin(phase)+.029*power[0];
      const hipX=mix(-.087,-.208,moving)*turn,hipY=-.184-.178*moving+dy;
      const chestX=mix(.035,.221,moving)*turn,chestY=-.56+.156*moving+dy;
      const x=m.x*W,y=branchY(m.x,right);
      const headX=chestX+turn*mix(.038,.148,moving),headY=chestY-.184+.049*moving;
      m.hx=(right?W-x:x)+(right?-1:1)*unit*headX;m.hy=y+unit*headY;m.hr=unit;
      side(right);space(x,y,unit);
      oval(0,.007,.28+.15*moving,.039,'#07151689');
      // Keep the tail trailing behind even as the head changes direction.
      g.save();g.translate(hipX,0);g.scale(turn||.01,1);tail(0,hipY,c,phase,moving,false);restore();
      const step=n=>{
        const p=(m.gait+n+4)%1;
        const dx=p<.55 ? .186-.372*p/.55:-.186+.372*smooth((p-.55)/.45);
        return [dx*moving*turn,-.033-(p<.55?0:.144*sin(Math.PI*(p-.55)/.45)*moving)]
      };
      function leg(far) {
        let [dx,dy]=step(far ? .5:0),ankle=mix(far ? .138:.038,-.197,moving)*turn+dx;
        limb(hipX,hipY,ankle*.61+.116*turn,hipY-.055+moving*.132,ankle,dy,c,true,far,false,turn<0?3.14:0)
      }
      function arm(far) {
        let [dx,dy]=step(far ? .16:.66);
        const groom=far?0:(1-moving)*smooth((cos(phase*.75+2.18)-.69)*4);
        const xx=turn*mix(far ? .267:.193,.291,moving)+dx;
        const p=chestX+turn*(far ? .128:-.052-.048*groom);
        const q=chestY+.265-.169*groom-.063*moving;
        limb(chestX+(far ? .089:-.067)*turn,chestY+.084,p,q,mix(xx,headX-.24*turn,groom),
             mix(dy,headY+.084+.039*sin(phase*10.4),groom),c,false,far,!!groom,-groom*1.22)
      }
      arm(true);leg(true);
      g.save(); if(turn<0)g.scale(-1,1);
      torso(abs(hipX)*-1,hipY,abs(chestX),chestY,c);restore();
      leg(false);
      const look=eyes(m);look[0]=mix(look[0],turn,moving*.75);
      face(headX,headY,c,...look);
      arm(false);
      restore();restore()
    }
    function climber(m,dt) {
      const c=coats[2], unit=sw*m.size, away=m.hide>t;
      m.rise=clamp(m.rise+dt*(away?1.16:-.59));
      const climb=smooth(m.rise), pulling=sin(m.rise*TAU*4),a=t*1.64+.44;
      m.alert=ease(m.alert,away?1:0,10,dt);
      const angle=((.152+.025*power[0])*sin(a)+.082*sin(.66*a-.43))*(narrow ? .62:1);
      let x=W*(narrow ? .296:.366),y=-H*.025;
      const length=(.383*H-.654*unit)*(1-1.6*climb);
      space(x,y,1,-angle);
      // A twisting liana with a free, flexible end.
      const h=.456*H;
      arc([0,0,-.028*unit,h*.34,.02*unit,h*.68,.108*unit,h],'#132f2b',.046*unit);
      arc([-.012*unit,0,-.044*unit,h*.34,.01*unit,h*.67,.095*unit,h],'#6c8450',.011*unit);
      arc([.106*unit,h,.118*unit,h+.177*unit,.029*unit,h+.197*unit,-.101*unit,h+.213*unit],'#28432f',.024*unit);
      const drip=frac(t*.527);
      g.save();g.translate(-.101*unit,h+.213*unit);g.rotate(angle);
      const weight=.009+.005*min(1,drip*1.36),fall=pow(max(0,(drip-.8)*5),2);
      oval(0,.012*unit+fall*.49*H,weight*unit,weight*(1.35+6*fall)*unit,cr(190,246,243,.74*(1-fall)));
      restore();
      // Explicit curves keep the attached leaves stable between frames.
      for(let q=0;q<7;q++){
        let u=q/7;
        space(.075*unit*u*u,h*(.04+u*.44),unit*(.22+.04*sin(q*37)),(q%2 ? .62:2.41)+.063*sin(a+.7*q));
        g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(.31,-.5,1,.04);g.quadraticCurveTo(.39,.46,0,0);
        fill(grad(0,0,1,0,'#1c4833','#40733d','#284632'));line([0,0,.86,.036],'#92ac5d',.014);
        restore()
      }
      m.hx=x+sin(angle)*(length+.52*unit)+.281*unit;
      m.hy=y+cos(angle)*(length+.52*unit);
      m.hr=unit;
      space(0,length,unit);
      const sway=sin(a-.51)*.111;

      let X=.241+sway,Y=.576+.034*cos(a*1.07);
      let hipX=.222+1.64*sway,hipY=.931+.028*sin(a);
      g.translate(0,1.26);
      const rise=-1.26;
      X+=.037;Y+=rise;hipY+=rise;
      tail(hipX,hipY,c,a+.78,.05,true);
      limb(X-.073,Y+.097,.076,rise+.373+.084*pulling,.036,rise+.21*max(0,pulling),
           c,false,true,true,Math.PI*.78);
      limb(hipX,hipY,.244+sway,hipY+.124,.092,hipY+.344,c,true,true,true,1.75);
      torso(hipX,hipY,X,Y,c);
      const footX=.55+.175*sin(a-.95)+sway;
      limb(hipX,hipY,hipX+.209,hipY+.024,footX,hipY+.202+.11*cos(a),c,true,false,false,1.18);
      const look=eyes(m);look[1]+=.15*sin(a+.83);
      face(X+.022,Y-.138,c,...look);
      const touch=max(smooth(9*climb),smooth((sin(.47*a)-.31)*1.49));
      const xx=mix(X+.336+.162*sin(a*1.07),.042,touch),yy=mix(Y+.451+.106*sin(2*a),rise+.603-.201*pulling,touch);
      limb(X+.128,Y+.131,mix(X+.282,.274,touch),mix(Y+.339,rise+.831,touch),
           xx,yy,c,false,false,true,1.33+touch*1.26);
      restore();restore()
    }

    const frac=v=>v-Math.floor(v);
    function morning(){
      const bass=power[0],mid=power[1],treble=power[2];
      g.save();g.globalCompositeOperation='screen';
      glow(sx,sy,(.19+.03*bass)*S,cr(255,201,133,.18+.18*bass),cr(255,207,129,.05+.08*mid),'#ffc36900');
      for(let j=0;j<4;j++){
        const d=(j-1.6)*S*.042+sin(.176*t+j)*S*.017;
        shape([sx+S*.023,sy-.009*S,sx-S*.021,sy+.006*S,sx-S*.352+d,H*.766,sx-S*.29+d,H*.767],
          vertical(sy,H*.764,cr(255,235,184,.022+.014*mid),'#ffed9f00'))
      }
      restore();
      for(const [x,y,h,w] of falls){
        for(let i=0;i<8;i++){
          let a=frac(i*.157+t*(.473+.079*i)),xx=x+w*(.32*sin(i*3.4)-.16*sin(a*3));
          line([xx,y+a*h,xx-.04*w,y+(a+.1)*h],cr(201,255,242,.23*sin(a*Math.PI)),w*.102)
        }
      }
      for(const [x,y,z,offset] of ripples){
        const q=frac(y+t*.035*z);
        const yy=sea+q*.219*H;
        const xx=sx+(x-.5)*S*(.071+.192*q)+.009*S*sin(offset+t*z);
        const pulse=pow(.5+.5*sin(offset+t*(z*2.9+1.6)),4)*(1-q*.44);
        const radius=S*(.0012+.00158*q)*z;
        const a=pulse*(.79+.29*treble);
        if(yy>H*.66 && xx>W*.592)continue;
        oval(xx,yy,radius*(3.3+2*pulse+2.6*bass),max(.4,radius*.35),cr(255,251,197,a));
        if(pulse>.57)oval(xx,yy,radius*.62,radius*1.93,cr(255,253,212,a*.83))
      }
      // A flock drifts over the misty pass.
      for(let i=0;i<6;i++){
        const f=frac(.302+t*.016-i*.025), xx=W*(.301+.478*f);
        const yy=H*(.318+.033*sin(i*1.68)+.021*sin(.76*t+.6*i)-.086*sin(f*3.14));
        const l=S*(.009+.004*cos(i*27));
        let dy=sin(t*(4.4+.12*i)+2*i)*.274-.294;
        g.globalAlpha=smooth(7*f)*smooth(5-5*f)*.84;
        space(xx,yy,l,.09*sin(t+i));
        shape([-1,dy,-.44,dy*.28,0,.24,.46,dy*.27,1,dy,.42,dy*.48,0,0,-.45,dy*.48],'#163945');
        restore();
      }
      g.globalAlpha=1;
    }
    function weather() {
      const bass=power[0],mid=power[1],hi=power[2],wind=.146+.031*sin(t*.37)+.016*mid;
      const speed=t*.68;
      const sizes=[.59,.98,1.31];
      for(let n=0;n<3;n++) {
        g.beginPath();
        for(let i=n;i<drops.length;i+=3) {
          const [u,v,s,r]=drops[i],dist=s*speed,y=(frac(v+dist)*1.12-.06)*H;
          const x=(frac(u-dist*.136*H/W)*W)+S*.009*sin(t+.6*u);
          const len=S*(.014+.021*r)*s*sizes[n]*(1+.32*hi);
          g.moveTo(x,y);g.lineTo(x-wind*len,y+len)
        }
        stroke(cr(194,248,255,(.087+.04*n)*(1+hi*.49)),sizes[n]*.81)
      }
      // Drops striking the surface of the lagoon.
      for(let i=0;i<26;i++){
        const a=frac(t*(1.12+.071*(i%4))+i*.682);
        let x=W*(.451+.162*frac(5.634*i)),y=H*(.598+.12*frac(.736*i));
        g.beginPath();g.ellipse(x,y,(.001+.012*a)*S,(.0005+.002*a)*S,0,0,TAU);
        stroke(cr(207,252,238,.36*(1-a)),.77);
      }
      for(const [x,y,p,s] of sparks){
        const u=x*W+S*.027*sin(t*.61+p*4);
        const v=y*H+S*.041*cos(.47*t+p*2.3)+S*.009*cos(t*1.33+p);
        const lum=pow(.5+.5*cos(p*12+t*(.78+s*1.22)),2.73)*(.64+.46*mid);
        if(lum<.05)continue;
        const r=S*(.00095+.00115*s)*(1+.61*bass);
        glow(u,v,r*7,cr(255,204,62,.51*lum),cr(255,191,46,.175*lum),'#ff932000');
        oval(u,v,r,r*.79,cr(255,250,169,lum))
      }
    }
    function render(dt) {
      t+=dt;
      for(let j=0;j<3;j++)power[j]=ease(power[j],target[j],target[j]>power[j]?13:4,dt);
      g=out;g.setTransform(D,0,0,D,0,0);
      g.drawImage(back,0,0,W,H);
      morning();
      climber(actors[2],dt);walker(actors[0],dt);walker(actors[1],dt);
      g.drawImage(front,0,0,W,H);
      let i=0;
      for(const [b,x,y,s,a] of breeze){
        const flutter=.064*sin(i++*7+t*.96)+.018*sin(t*2.34+i)+.022*power[1];
        space(x,y,1,a+flutter);g.drawImage(b,-1.175*s,-1.175*s,2.35*s,2.35*s);restore()
      }
      weather();
    }

    function setup(){
      const rect=canvas.getBoundingClientRect();
      W=Math.round(rect.width); H=Math.round(rect.height);
      if(!W||!H)return false;
      D=min(2,window.devicePixelRatio || 1,sqrt(2400000/(W*H)));
      for(const c of [canvas,back,front]){c.width=Math.ceil(W*D); c.height=Math.ceil(H*D)}
      S=min(H,W*.91);narrow=W<H*.94;
      sx=W*(narrow ? .547:.557); sy=H*.363; sea=H*.544;sw= min(H*.149,W*.182);
      compose();return true
    }

    function scare(event){
      if(dead||document.hidden||!visible||!W)return;
      if(event.target!==canvas && getComputedStyle(canvas).pointerEvents!=='none')return;
      const rect=canvas.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const x=(event.clientX-rect.left)*W/rect.width,y=(event.clientY-rect.top)*H/rect.height;
      pointer.x=x;pointer.y=y;pointer.until=t+2.2;
      for(const m of actors) {
        if(m.hide>t)continue;
        const d=hypot((x-m.hx)*1.38,(y-m.hy-m.hr*.194));
        if(d>m.hr*.709)continue;
        m.hide=t+range(2.18,3.8);m.alert=1;
      }
    }
    function draw(now){
      frame=0;
      if(dead||document.hidden||!visible)return;
      const period=lowMotion.matches?65:1000/40;
      if(resizePending) {
        resizePending=false;
        if(!setup())return;
        last=0;
      }
      if(!last||now-last>=period-.6){
        const dt=last?min((now-last)*.001,.062):0;
        last=now;render(dt*(lowMotion.matches ? .63:1));
      }
      frame=requestAnimationFrame(draw)
    }
    function resume(){
      if(frame)cancelAnimationFrame(frame);
      frame=last=0;
      if(!dead&&!document.hidden&&visible)frame=requestAnimationFrame(draw)
    }
    let resizeTimer=0;
    function resized(){
      if(dead)return;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w===W&&h===H&&W)return;
      clearTimeout(resizeTimer);
      if(!W||!H){resizePending=true;resume();return}
      if(w&&h)resizeTimer=setTimeout(()=>{if(!dead){resizePending=true;resume()}},106)
    }
    const io=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
      visible=entries[entries.length-1].isIntersecting;resume()
    }):null;
    const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(resized):null;
    io?.observe(canvas);ro?.observe(canvas);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('resize',resized,{passive:true});
    window.addEventListener('pointermove',scare,{passive:true});
    window.addEventListener('pointerdown',scare,{passive:true});
    resume();
    return {
      setSound(low,mid,high){
        target[0]=clamp(+low||0);target[1]=clamp(+mid||0);target[2]=clamp(+high||0)
      },
      destroy(){
        if(dead)return;
        dead=true;
        clearTimeout(resizeTimer);
        if(frame)cancelAnimationFrame(frame);
        io?.disconnect();ro?.disconnect();
        document.removeEventListener('visibilitychange',resume);
        window.removeEventListener('resize',resized);
        window.removeEventListener('pointermove',scare);
        window.removeEventListener('pointerdown',scare);
        for(const c of [back,front])c.width=c.height=1;
        breeze.length=ripples.length=falls.length=drops.length=sparks.length=0
      }
    }
  };
})();
