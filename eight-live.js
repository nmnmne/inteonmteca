/* Eight album screens. The host owns sizing, playback and the render loop.
   All animation is local. The three input envelopes are the only audio data. */
(() => {
  'use strict';
  const names = ['Винил','Магнитофон','Спектр','Орбита','Уровни','Рельеф','Сигнал','Горизонт'];
  const {sin,cos,sqrt,abs,min,max,PI,exp,pow,floor} = Math, TAU=2*PI;
  const unit=x=>Number.isFinite(x)?min(1,max(0,x)):0;
  const ease=x=>x*x*(3-2*x);
  const hh=x=>{x=max(0,Number.isFinite(x)?floor(x):0);return String(floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0')};
  const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const metal=['#342e2b','#e6dfc9','#82796e','#e7dcca','#454243','#16181b','#aba494','#5b514a','#f7e8d0','#40362d','#342e2b'];
  const cap=['#faf4e1','#d8cbb5','#71675a','#454342','#9a8f7e','#ece3d5'];
  const mono='"Cascadia Mono",Consolas,"SFMono-Regular",monospace';
  window.makeAlbumScreens=function(canvas,onFaceChange){
    const main=canvas.getContext('2d',{alpha:false});
    if(!main)throw new Error('Canvas 2D is unavailable');
    const doc=canvas.ownerDocument||document;
    const surface=()=>doc.createElement('canvas');
    const backdrop=surface(),swap=surface(),texture=surface();
    const fix=backdrop.getContext('2d',{alpha:false}),swapCtx=swap.getContext('2d',{alpha:false});
    const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
    let ctx=main, W=0,H=0,X=0,Y=0,px=0,pw=0,ph=0,portrait=false;
    let mode=0,auto=true,disposed=false,fresh=true,painted=false,announce=true;
    let previous=null,fadeStart=null,fadeLength=0,elapsed=0,phase=0,paused=false;
    let lo=0,mi=0,hi=0,p=0,dt=0,at=0,dur=0,name='',frozen=false;
    const peaks=new Float32Array(120),meters=new Float32Array(3);
    const history=new Float32Array(144);let cursor=0,record=0,feed=0,takeUp=0;
    texture.width=texture.height=172;
    const tex=texture.getContext('2d'),noise=tex.createImageData(172,172),random=rng(431);
    for(let i=0;i<noise.data.length;i+=4){
      const intensity=random()<.5?0:255;
      noise.data[i]=noise.data[i+1]=noise.data[i+2]=intensity;noise.data[i+3]=floor(10*random());
    }
    tex.putImageData(noise,0,0);
    function ramp(grad,colors){
      for(let j=0;j<colors.length;j++){
        const c=colors[j];if(Array.isArray(c))grad.addColorStop(c[0],c[1]);
        else grad.addColorStop(j/(colors.length-1),c);
      }
      return grad;
    }
    const lin=(x1,y1,x2,y2,c)=>ramp(ctx.createLinearGradient(x1,y1,x2,y2),c);
    const vert=(u,v,c)=>lin(0,u,0,v,c);
    const rad=(x,y,r,c)=>ramp(ctx.createRadialGradient(x,y,0,x,y,max(.01,r)),c);
    const turn=(x,y,c=metal,a=0)=>ramp(typeof ctx.createConicGradient==='function'?ctx.createConicGradient(a,x,y):ctx.createLinearGradient(x-150,y-70,x+150,y+70),c);
    function color(fill,stroke,w=1){
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      if(stroke){ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke()}
    }
    function box(x,y,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
    function tile(x,y,w,h,r,fill,edge,width=1){
      ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
      color(fill,edge,width);
    }
    function dot(x,y,r,fill,edge,width=1){
      ctx.beginPath();ctx.arc(x,y,max(.01,r),0,TAU);color(fill,edge,width);
    }
    function line(x,y,a,b,c,w=1){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);color(null,c,w);
    }
    function arc(x,y,r,a,b,c,w=1){ctx.beginPath();ctx.arc(x,y,r,a,b);color(null,c,w)}
    function label(value,x,y,size,c,maxW,weight=500,font=mono,align='center'){
      ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=c;ctx.font=weight+' '+size+'px '+font;
      ctx.fillText(value,x,y,max(1,maxW||W));
    }
    function cutTitle(value,x,y,maxW,size,fill){
      value=String(value).slice(0,200).trim();
      ctx.font='600 '+size+'px "Segoe UI",sans-serif';
      const measure=v=>ctx.measureText(v).width;
      if(measure(value)>maxW*1.086){
        let a=0,b=value.length;
        while(a+1<b){
          const middle=(a+b)>>1;
          if(measure(value.slice(0,middle)+'…')<maxW*1.075)a=middle;
          else b=middle;
        }
        value=value.slice(0,a).trimEnd()+'…';
      }
      label(value,x,y,size,fill,maxW,600,'"Segoe UI",sans-serif');
    }
    function haze(x,y,r,c){
      box(x-r,y-r,r*2,r*2,rad(x,y,r,[c,c.slice(0,7)+'00']));
    }
    function grain(alpha=.72){
      ctx.save();ctx.globalAlpha=alpha;box(0,0,W,H,ctx.createPattern(texture,'repeat'));ctx.restore();
    }
    function shade(amount='#00000095'){
      box(0,0,W,H,rad(X,Y,Math.hypot(X,Y),[[0,'#00000000'],[.60,'#00000000'],[1,amount]]));
    }
    function stars(seed,count,limit=1){
      const gen=rng(seed);
      for(let j=0;j<count;j++){
        const x=gen()*W,y=gen()*H*limit,a=gen(),r=.36+1.6*a*a*a*a;
        if(a>.973)haze(x,y,r*6,'#ebc4fc62');
        dot(x,y,r,a>.93?'#ffe9db':a>.54?'#f0ebffac':'#dfedfe5a');
      }
    }
    function base(paint){
      if(fresh){
        ctx=fix;ctx.setTransform(px,0,0,px,0,0);ctx.save();
        try{paint()}finally{ctx.restore();ctx=main}
        fresh=false;
      }
      ctx.drawImage(backdrop,0,0,W,H);
    }
    function dial(x,y,r){
      dot(x,y+1.5,r+1.4,'#080808');
      dot(x,y,r,turn(x,y,metal,.4),'#262225',.9);
      dot(x,y,r*.76,lin(x-r,y-r,x+r,y+r,cap),'#161615',.8);
      line(x-r*.35,y-r*.21,x+r*.35,y+r*.21,'#454341',max(1,r*.14));
    }
    const layers=(a,b,c,x=.38,y=.32)=>{
      box(0,0,W,H,vert(0,H,[b,c]));
      haze(W*x,H*y,max(W,H)*.8,a);
    };
    function vinyl(){
      const wide=W/H>1.31, R=min(W*(wide?.254:.399),H*(wide?.401:.313));
      const x=wide?max(R*1.24,W*.299):X-R*.054;
      const y=wide?Y:H*.417;
      const tx=wide?(W+x+R*1.21)/2:X;
      const ty=wide?Y+H*.026:y+R+min(162,H*.129);
      const space=wide?min(W-(x+R*1.25)-.079*W,735):W*.78;
      base(()=>{
        layers('#6d372bbf','#281819','#09090d');
        box(0,0,W,H,lin(0,0,W,0,['#f5c29a08','#3a2b2600','#23191980']));
        const rr=rng(7);
        for(let i=0;i<H;i+=1.8)line(0,i,W,i,rr()>.4?'#ffceab06':'#0000000c',.85);
        haze(x-R*.54,y-R*.23,R*1.86,'#ff81532d');
        ctx.save();ctx.translate(x,y);ctx.scale(R/300,R/300);
        dot(3,14,319,'#080709b0');dot(0,0,317,'#0e0e11','#ffddbf64',1.8);
        dot(0,0,313,turn(0,0));dot(0,0,308,'#202027');
        for(let j=0;j<220;j++){
          const a=j*TAU/220;line(cos(a)*304,sin(a)*304,cos(a)*308,sin(a)*308,j%5?'#b8b2a1':'#fffaf3',1.5);
        }
        dot(0,0,302,'#030307','#beb7a463',1.2);
        dot(0,0,298,turn(0,0,['#10101a','#09090e','#171822','#4d473f','#202026','#0c0b10','#07070a','#101018','#111219','#34303a','#797074','#201f29','#0c0b11','#10101a'],-.1));
        for(let i=111;i<293;i+=1.54){
          const breakBand=[150,183,231,262,286].some(n=>abs(n-i)<1.9);
          dot(0,0,i,null,breakBand?'#050507ea':(rr()>.55?'#00000092':'#ebe6eb28'),breakBand?1.84:.61);
        }
        arc(0,0,295,4.21,5.83,'#d7eaff70',.95);
        arc(0,0,294,.9,2.1,'#e2af8392',1.65);
        dot(0,0,107,'#100d0d','#d8b8b43d',1.5);
        ctx.restore();grain(.6);shade('#00000080');
      });
      ctx.save();ctx.translate(x,y);ctx.scale(R/300,R/300);
      ctx.save();ctx.rotate((phase*.54)%TAU);
      dot(0,0,101,vert(-100,100,['#ffa477','#ed6c4a','#a93430']),'#390f14',1.8);
      ctx.save();ctx.clip();
      for(let j=0;j<7;j++){
        const yy=13+j*7.1;
        line(-100,yy,100,yy,'#431616',1.6+j*.29);
      }
      dot(-44,-19,21,'#431516');dot(-27,-19,21,'#431516');
      dot(-27,-19,12,'#fc8c60');dot(-27,-19,7,'#431516');
      label('33 ⅓',43,-17,13,'#401515',50,700);
      label('inteonmteca',0,-61,18,'#3b1516',139,700,'"Segoe UI",sans-serif');
      label('S I D E   A',0,72,11,'#3b1516',106,700);ctx.restore();
      dot(0,0,94,null,'#510b14',1);dot(0,0,49,null,'#520d194d',1);
      ctx.restore();
      dot(2,2,11,'#1e1313');dot(0,0,9,turn(0,0));dot(0,0,6,'#e2ddd1');
      // Tangential arm. The cartridge follows the run-out groove.
      const ax=288,ay=-237;
      const angle=.07+.377*p,tipx=ax-sin(angle)*315,tipy=ay+cos(angle)*315;
      const endx=tipx-38,endy=tipy+39;
      ctx.lineCap=ctx.lineJoin='round';
      function tube(dx,dy,stroke,width){
        ctx.beginPath();ctx.moveTo(ax+sin(angle)*57+dx,ay-cos(angle)*57+dy);
        ctx.lineTo(tipx+dx,tipy+dy);ctx.lineTo(endx+dx,endy+dy);color(null,stroke,width);
      }
      tube(7,12,'#03020480',18);tube(0,0,'#08070a',14);tube(0,0,'#928879',10);
      tube(-2,-.4,'#e7dcca',5);tube(-2,-.6,'#fcf5e8',1.6);
      ctx.save();ctx.translate(endx,endy);ctx.rotate(.73);
      tile(-13,-12,26,52,4,'#221f20','#b8a995',1.2);tile(-11,21,22,18,2,'#de5c42');
      line(-7,-3,7,-3,'#e9ddd3',3);ctx.restore();
      dot(ax+2,ay+5,37,'#080706');dot(ax,ay,36,turn(ax,ay));
      dot(ax,ay,29,'#232127','#a99c8b',1.5);dial(ax,ay,16);
      ctx.restore();
      const f=wide?min(45,space*.09):min(41,H*.037);
      const parts=name.split(/\s+[—–-]\s+/),stacked=(wide||H/W>1.29)&&parts.length>1;
      const title=stacked?parts.slice(1).join(' — '):(name||'inteonmteca');
      if(stacked)cutTitle(parts[0],tx,ty-f*2.52,space,f*.68,'#ffb592');
      ctx.font='600 '+f+'px "Segoe UI",sans-serif';
      const size=max(f*.74,min(f,f*space/max(1,ctx.measureText(title).width)));
      cutTitle(title,tx,ty-f*1.48,space,size,'#fff0dc');
      const n=51,dx=space/n;
      for(let j=0;j<n;j++){
        const a=j/(n-1),amp=band(a),b=(.4+.22*cos(j*.51+phase*1.9)+.21*cos(j*1.9-phase*2.7)+.15*sin(j*.91+phase));
        const v=3+f*(.22+1.58*amp)*max(.05,b);
        tile(tx-space/2+j*dx,ty-v/2,dx*.51,v,dx*.19,a<p?'#ff926b':'#f9ded06a');
      }
      label(hh(at)+'   /   '+hh(dur),tx,ty+f*1.48,f*.66,'#ffddc3',space);
    }
    function tape(){
      const R=min(W*.204,H*.302),x1=X-R*1.206,x2=X+R*1.206,y=Y-R*.242;
      const rz=R/210,ys=y+R*1.107;
      const rl=(u)=>sqrt(.13+.54*u)*R;
      base(()=>{
        layers('#99734664','#2d2b28','#111415',.62,.31);
        box(0,0,W,H,lin(0,0,W,0,['#06090e95','#00000000','#303a3944','#00000000','#06090eb0']));
        for(let j=2;j<W;j+=2.6)line(j,0,j,H,'#c7aea20b',1.06);
        for(const x of [x1,x2]){
          dot(x+R*.013,y+R*.035,R*1.059,'#151616a6');
          dot(x,y,R*1.031,'#0c0b0b','#e2c69740',1.4);
          dot(x,y,R*.99,rad(x,y,R,['#17181b','#343435','#15171b']));
        }
        // Tape guides, pinch rollers and the head block.
        const gy=ys+R*.12;
        for(const side of [-1,1]){
          const gx=X+side*1.38*R;
          dot(gx,gy,R*.15,'#0a0c0d','#373b41',3);
          dial(gx,gy,R*.097);
          dial(X+side*.96*R,gy+R*.075,R*.065);
        }
        tile(X-R*.753,gy-R*.21,R*1.506,R*.495,9,'#171514','#aea18b',2);
        tile(X-R*.714,gy-R*.19,R*1.428,R*.443,7,vert(gy-R*.17,gy+R*.24,['#060603','#181004','#40301a']));
        for(let j=-1;j<2;j+=2)dial(X+R*j*.64,gy+R*.027,R*.044);
        if(H/W>1.1){
          cutTitle(name||'inteonmteca',X,y-R*1.65,W*.81,min(40,H*.036),'#f4debd');
          for(let j=-1;j<=1;j+=2)line(X+R*j*.2,y-R*1.35,X+R*j*1.5,y-R*1.35,'#caba9040',1.5);
          dot(X,y-R*1.35,4,'#e6ae5e');
        }else if(W/H>1.8){
          for(let j=0;j<20;j++){
            const by=Y+(j-9.5)*12;
            for(const side of [-1,1]){
              const bx=X+side*(R*2.35+(W/2-R*2.35)*.5);
              tile(bx-39,by,78,5,2,'#090a0d','#b7a68834',1);
            }
          }
        }
        grain(.83);shade('#000000a7');
      });
      const gy=ys+R*.12;
      for(const [x,u,side] of [[x1,1-p,-1],[x2,p,1]]){
        const r=rl(u),gx=X+side*1.38*R;
        const alpha=Math.atan2(gx-x,gy-y)+side*Math.acos(min(1,(r-.145*R)/Math.hypot(gx-x,gy-y)));
        line(x+r*sin(alpha),y+r*cos(alpha),gx+R*.145*sin(alpha),gy+R*.145*cos(alpha),'#21100d',4*rz);
        const a=side<0?feed:takeUp;
        ctx.save();ctx.translate(x,y);ctx.scale(rz,rz);
        dot(0,0,r/rz,rad(0,0,r/rz,['#33201a','#1a1010','#502a1d','#241616']),'#9d7657',1.6);
        for(let i=72;i<r/rz;i+=4)dot(0,0,i,null,i%3?'#1a120dd9':'#cb92512b',.85);
        const silver=turn(0,0,['#938777','#e9d8b7','#816e56','#f7e5c4','#a58b6a','#5d5244','#dfcfac','#e0c49c','#8c7764','#938777'],.5+a*.21);
        dot(0,0,208,null,'#1c1c1b',5.7);dot(0,0,202,null,silver,13.2);
        dot(0,0,207,null,'#faf1d677',2);
        ctx.save();ctx.rotate(a);
        for(let j=0;j<6;j++){
          ctx.rotate(TAU/6);
          ctx.beginPath();ctx.moveTo(-44,-43);ctx.quadraticCurveTo(-8,-105,-26,-185);
          ctx.quadraticCurveTo(-28,-200,-62,-201);ctx.lineTo(59,-201);
          ctx.quadraticCurveTo(23,-195,24,-176);ctx.quadraticCurveTo(7,-91,42,-40);ctx.closePath();
          color(lin(-31,0,35,0,['#65503f','#bdaa8c','#e4d6bb','#c6b699','#a29070']),'#e3cfaf',1.3);
          dot(0,-157,9.5,'#100d0b','#a7916b',1.1);dot(0,-157,7.8,null,'#42362b',1.9);
          line(-10,-102,-13,-129,'#58473053',1.4);
        }
        dot(0,0,75,turn(0,0,metal),'#181719',1.5);dot(0,0,67,'#bdb298','#f4e8d2',1);
        for(let j=0;j<3;j++){ctx.rotate(TAU/3);dial(0,56,6.6)}
        dot(0,0,43,'#161617','#736551',2.4);dot(0,0,38,'#34302d','#0b0c0c',4);
        for(let j=0;j<3;j++){ctx.rotate(TAU/3);tile(-7,-36,14,25,5,'#131216')}
        ctx.restore();dial(0,0,13);ctx.restore();
      }
      const digits=hh(at);
      label(digits,X,gy+.028*R,.273*R,'#ffb95a',R*.98,600);
      const n=19,dx=.78*R/n;
      for(let j=0;j<n;j++){
        const val=band(j/(n-1)),h=2+val*R*.1;
        box(X-R*.39+dx*j,gy+R*.38-h/2,dx*.64,h,j<n*p?'#e9bd7a':'#d6c9b65c');
      }
    }
    function band(t){
      const blend=t<.5?lo+(mi-lo)*ease(t*2):mi+(hi-mi)*ease(t*2-1);
      return max(0,blend);
    }
    function spectrum(){
      const n=portrait?39:W/H<1.6?57:81;
      const width=W*.84,dx=width/n,start=X-.5*width;
      const top=H*(portrait?.243:.19),bottom=H*(portrait?.697:.738),h=bottom-top;
      const step=h/30;
      base(()=>{
        layers('#0d638d65','#071927','#020814',.23,.54);
        haze(.79*W,.53*H,W*.37,'#17507955');
        for(let i=0;i<=30;i++){
          const y=bottom-i*step;line(start,y,W-start,y,i%6?'#30c8ff11':'#82e9fb39',1.06);
          if(!(i%6))label(String(floor(100*i/30)),start-.011*W,y,portrait?16:15,'#a5eaff99',W*.058,500,mono,'right');
        }
        for(let i=0;i<=n;i+=3)line(start+dx*i,top,start+dx*i,bottom,'#a4deec18');
        box(start,bottom,width,2,'#85eff9ab');
        for(const [i,t] of ['НИЗ','СЕРЕДИНА','ВЕРХ'].entries()){
          const x=start+width*(i+.5)/3,ty=bottom+H*.08;
          label(t,x,ty,portrait?19:18,'#8de6ed',width*.29,600);
          line(x-width*.125,ty-H*.035,x+width*.125,ty-H*.035,'#68f3ff68',1.5);
        }
        grain(.44);shade();
      });
      const c=vert(bottom,top,['#2486c5','#50e9ef','#aefce8','#f9e89b','#ff895f']);
      const ref=vert(bottom,bottom+H*.15,['#1fefec29','#35c3dd00']);
      for(let j=0;j<n;j++){
        const q=j/(n-1),b=band(q),a=min(1,b*(.835+.205*sin(q*26+phase*1.4)+.158*sin(68*q-phase*2.21)+.082*cos(190*q+phase*.89))+.018);
        const x=start+j*dx+dx*.117,v=dx*.757;
        peaks[j]=max(a,peaks[j]-dt*.346);
        const m=max(1,Math.round(a*30));
        ctx.fillStyle=c;
        for(let k=0;k<m;k++)ctx.fillRect(x,bottom-(k+.92)*step,v,step*.731);
        box(x,bottom+3,v,min(H*.131,a*H*.21),ref);
        const capY=bottom-max(1.33,30*peaks[j]+.94)*step;
        box(x,capY,v,step*.18,'#fefbe4');
      }
      for(const [i,v]of [lo,mi,hi].entries()){
        const x=start+width*(i+.5)/3,s=String(Math.round(v*100)).padStart(2,'0');
        label(s,x,top-H*.062,portrait?44:38,'#ccfffd',width*.2,500);
      }
    }
    function orbit(){
      const R=min(H*.239,W*.224),cx=X,cy=Y-R*.048;
      base(()=>{
        layers('#6d498150','#110e29','#040416',.4,.4);
        const gen=rng(293);
        for(let j=0;j<90;j++){
          const x=W*gen(),y=cy+.42*(X-x)+(gen()-.5)*R*2.85;
          haze(x,y,R*(.25+gen()*1.14),['#9564da10','#d4529e0a','#687cfa12'][j%3]);
        }
        stars(281,Math.ceil(W*H/1650));haze(cx,cy,R*2.88,'#9b95ff33');
        grain(.45);shade('#00000880');
      });
      const tilt=-.34+sin(phase*.086)*.115;
      ctx.save();ctx.translate(cx,cy);ctx.rotate(tilt);ctx.scale(R/190,R/190);
      const lift=.254+sin(phase*.21)*.065+mi*.071;
      const satellite=(n,front)=>{
        const a=phase*(n===1?.34:.27)+n*2.15;
        if((sin(a)>0)!==front)return;
        const radius=n===1?413:508,x=radius*cos(a),y=radius*lift*sin(a),r=n===1?16:9;
        haze(x,y,r*3.2,'#ffd3f477');
        dot(x+1.5,y+1,r+.7,'#0f0b20');
        dot(x,y,r,rad(x-r*.5,y-r*.52,r*1.35,['#fffef3','#eac3ee','#614ca2','#100e27']));
      };
      function rings(front){
        const gen=rng(584);
        for(let n=0;n<36;n++){
          const radius=n<26?227+n*5.36:n<34?376+(n-26)*6.7:n===34?449:508;
          const alpha=n<26?floor(34+gen()*80+hi*43):floor(44+gen()*39);
          ctx.beginPath();ctx.ellipse(0,0,radius,radius*lift,0,front?0:PI,front?PI:TAU);
          color(null,n===21||n===2?'#ffe5cfce':'#dfbcfa'+alpha.toString(16).padStart(2,'0'),n===2?3.2:n%6===0?2.36:.77);
        }
        for(let j=0;j<112;j++){
          const a=gen()*TAU+phase*(.14+.24*gen());
          const rr=230+gen()*190;if((sin(a)>0)!==front)continue;
          dot(cos(a)*rr,sin(a)*rr*lift,.5+gen()*1.45,'#ffecdbbb');
        }
        satellite(1,front);satellite(2,front);
      }
      rings(false);
      const r=177+7*lo;
      haze(-.56*r,-.39*r,1.81*r,'#ca93ff55');
      dot(0,0,r,rad(-r*.53,-r*.51,1.7*r,['#ffe3bd','#f2a4bb','#aa70bc','#6242a0','#231846','#0d0a1e']));
      ctx.save();ctx.clip();
      const gen=rng(62);
      for(let j=0;j<95;j++){
        const a=j/94,v=r*(-1.05+2.10*a),height=1.1+gen()*4.1,factor=.18+.86*(1-(2*a-1)**2);
        ctx.beginPath();
        for(let k=0;k<=40;k++){
          const u=(k/20-1),x=u*r,y=v+r*factor*(.117*(1-u*u)+.014*cos(9*u+3*a+phase*.38)+.009*sin(25*u+24*a-phase*.31));
          if(k)ctx.lineTo(x,y);else ctx.moveTo(x,y);
        }
        color(null,['#ffdda02c','#fbe3c03a','#ef958325','#31165435','#4c267937'][floor(gen()*5)],height);
      }
      box(-r,-r,2*r,2*r,rad(-.73*r,-.74*r,1.79*r,[[0,'#fff6cba8'],[.46,'#fff8df03'],[.62,'#442d8255'],[.82,'#10082be8'],[1,'#090819']]));
      dot(0,0,r,rad(0,0,r,[[0,'#939cfa00'],[.89,'#a5adfd00'],[.985,'#abaaff3b'],[1,'#f8d8ff88']]));
      ctx.restore();
      arc(0,0,r,PI*.89,PI*1.61,'#ffdfd3ed',1.8);
      rings(true);
      const glow=8+hi*12;
      haze(-r*.66,-r*.75,glow*4.5,'#fff6c5a6');
      ctx.restore();
    }
    function levels(){
      let layout=[];
      if(W/H>=1.48){
        const w=min(W*.292,H*.85);
        for(let j=0;j<3;j++)layout.push([X+(j-1)*w*1.064,Y,w]);
      }else if(W/H>.78){
        const w=min(W*.413,H*.461);
        layout=[[X,Y-w*.422,w],[X-w*.532,Y+w*.431,w],[X+w*.532,Y+w*.431,w]];
      }else{
        const w=min(W*.78,H*.333);
        for(let j=0;j<3;j++)layout.push([X,Y+(j-1)*w*.841,w]);
      }
      const letters=['НИЗ','СЕРЕДИНА','ВЕРХ'];
      base(()=>{
        layers('#69553b52','#211d1a','#080707');
        for(let i=0;i<190;i++){const y=i*H/190;line(0,y,W,y,'#ffe9c205',1)}
        for(const [j,[cx,cy,w]]of layout.entries()){
          ctx.save();ctx.translate(cx,cy);ctx.scale(w/440,w/440);
          tile(-219,-155,440,331,21,'#060504ad');
          tile(-220,-164,440,328,18,lin(-220,-170,220,170,['#a68959','#ffeeaf','#625a48','#262320','#a3804a']),'#040303',2);
          tile(-215,-159,430,318,15,vert(-159,159,['#494036','#2c2927','#161515','#2e2820']),'#2d2726',2);
          tile(-200,-142,400,283,8,'#0c0907','#86694a',1.8);
          tile(-191,-133,382,266,6,vert(-133,133,['#92693a','#ebbf7d','#ffe9b9','#fae2ad','#dcaf70','#8f623b']));
          ctx.save();ctx.clip();
          haze(0,54,208,'#fff0c994');
          box(-192,-135,384,270,lin(-192,0,192,0,['#44200c65','#a57b3800','#c5874000','#441e095c']));
          const y=95,R=179;
          arc(0,y,R,-PI/2-.966,-PI/2+.563,'#44301e',2.45);
          arc(0,y,R,-PI/2+.563,-PI/2+.966,'#a93921',5.1);
          arc(0,y,R-9,-PI/2-.966,-PI/2+.966,'#55332181',1.2);
          for(let i=0;i<=50;i++){
            const a=-.962+1.924*i/50,dx=sin(a),dy=cos(a),rr=i%5?7:15,c=i>=40?'#ad351f':'#392719';
            line(dx*(R+1),y-dy*(R+1),dx*(R+rr),y-dy*(R+rr),c,i%5?1.13:2.5);
            if(i%10===0)label(String(i/5),dx*(R+31),y-dy*(R+31),20,c,31,650);
          }
          label(letters[j],0,-12,24,'#382716',193,700,'"Segoe UI",sans-serif');
          for(let i=0;i<3;i++)dot((i-1)*12,16,2.4,i===j?'#ac3920':'#623a266b');
          ctx.restore();
          for(const dx of [-205,205])for(const dy of [-149,149])dial(dx,dy,5.1);
          ctx.restore();
        }
        grain(.54);shade('#0000006d');
      });
      for(const [j,[cx,cy,w]]of layout.entries()){
        const val=[lo,mi,hi][j], k=1-exp(-dt*(val>meters[j]?23:8));
        meters[j]+=((paused?0:val)-meters[j])*k;
        const a=-.962+1.924*meters[j];
        ctx.save();ctx.translate(cx,cy);ctx.scale(w/440,w/440);
        const x=sin(a)*192,y=95-cos(a)*192;
        line(1.6,98,x+3.1,y+4.4,'#65310c58',3.3);
        line(0,95,x,y,'#a11d11',3);
        dot(0,95,21,'#211914','#665039',3);
        dot(0,95,12,turn(0,95));
        dot(0,95,7,'#1c1813');
        tile(-190,-132,380,264,6,lin(0,-132,42,128,[[0,'#fffef913'],[.45,'#fffef922'],[.455,'#fffef901'],[1,'#f7d28113']]));
        ctx.restore();
      }
    }
    function relief(){
      base(()=>{
        layers('#158e7e59','#071622','#083d3b',.5,.4);
        stars(823,Math.ceil(W*H/2450),.57);
        const r=min(H*.17,W*.214),x=X,y=H*.396;
        haze(x,y,r*2.7,'#32c8a342');
        dot(x,y,r,vert(y-r,y+r,['#d5ffc9','#6ed5b5','#15858147']));
        for(let i=1;i<=5;i++)dot(x,y,r*(1.07+i*.15),null,i===1?'#aff7dc35':'#9efeeb1a',1);
        for(let j=0;j<90;j++){
          const a=j*TAU/90;
          line(x+sin(a)*r*1.1,y-cos(a)*r*1.1,x+sin(a)*r*(j%5?1.13:1.16),y-cos(a)*r*(j%5?1.13:1.16),'#a2ffe766',.94);
        }
        grain(.4);shade('#0000006a');
      });
      const n=portrait?106:141,rows=portrait?42:36;
      const speed=phase*.33;
      const amp=min(H*.259,W*.335);
      // A height field of longitudinal ridges, projected in rows from far to near.
      for(let j=0;j<=rows;j++){
        const z=j/rows,depth=.68+z*.91,front=H*(.49+.58*z*z);
        const tint=12+floor(26*(1-z));
        ctx.beginPath();
        const q=sin(z*8+speed*.27)*.036;
        for(let i=0;i<=n;i++){
          const a=i/n,x=(a-.5)*depth+q;
          const yk=history[(cursor+143-floor(100*z+21*abs(x)))%144];
          const ridge1=.91*exp(-pow((x-.178-.038*cos(z*11-speed))*10.4,2));
          const ridge2=.86*exp(-pow((x+.167+.031*sin(z*9+speed*.8))*10.9,2));
          const swell=.12*sin(x*17+z*13+speed)+.087*sin(x*41-z*11-speed*1.2)+.052*sin(x*83+z*21+speed*2)+.024*cos(161*x+z*23-speed);
          const height=(ridge1+ridge2)*(.54+.31*yk+.13*band(a))+.23*cos(9*x+z*18-speed*1.15)+swell;
          const y=front-amp*(height-.17)*(1.02-.27*z);
          if(!i)ctx.moveTo(0,y);else ctx.lineTo(W*a,y);
        }
        const alpha=unit(.42+z*.22+.18*mi+.18*sin(j*.92-speed*1.95));
        color(null,j%5===0?'#b9ffda':'rgba(105,244,198,'+alpha+')',j%5===0?2.45:1.42);
        ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();
        ctx.fillStyle='rgb('+floor(tint*.16)+','+floor(tint*1.43)+','+floor(tint*1.49)+')';ctx.fill();
      }
      shade('#020b10a6');
    }
    function signal(){
      const dim=min(W,H),R=dim*.352;
      base(()=>{
        layers('#6d1d6560','#190f28','#0c0d23',.45,.49);
        haze(X+W*.238,Y,H*.47,'#286cd331');
        const step=dim/16;
        for(let j=0;j<=Math.ceil(X/step);j++)for(const d of j?[-1,1]:[0]){
          const x=X+j*d*step;
          line(x,0,x,H,!j?'#ffd3ed45':'#e2ccfb18',1);
          for(let k=-2;k<=2;k++)line(x+k*step/5,Y-4,x+k*step/5,Y+4,'#ecdafd77',1);
        }
        for(let j=0;j<=Math.ceil(Y/step);j++)for(const d of j?[-1,1]:[0]){
          const y=Y+j*d*step;
          line(0,y,W,y,!j?'#ffd3ed45':'#e2ccfb18',1);
          for(let k=-2;k<=2;k++)line(X-4,y+k*step/5,X+4,y+k*step/5,'#ecdafd77',1);
        }
        dot(X,Y,R,null,'#f1dbf025',1.06);
        for(let j=0;j<120;j++){
          const a=j*TAU/120;
          line(X+R*sin(a),Y+R*cos(a),X+(R+(j%5?5:12))*sin(a),Y+(R+(j%5?5:12))*cos(a),j%5?'#dce4ff34':'#dce4ff70',1.05);
        }
        shade();grain(.47);
      });
      const a=phase*.79;
      const path=(j,c,width)=>{
        const z=j/25;
        ctx.beginPath();
        for(let i=0;i<=238;i++){
          const t=i/238,k=t-.5;
          const env=sin(PI*t);
          const u=(.44+.74*lo)*sin(TAU*k*1.8-1.6*a+z*.76);
          const v=(.19+.57*mi)*sin(TAU*k*3.82+2.01*a-z*1.42);
          const w=(.05+.19*hi)*cos(TAU*k*10.0-.84*a+z*1.95);
          const y=Y+env*R*.95*Math.tanh(.652*(u+v+w+.28*z*cos(17*k+.72*a)));
          if(i)ctx.lineTo(t*W,y);else ctx.moveTo(0,y);
        }
        color(null,c,width);
      };
      ctx.save();ctx.globalCompositeOperation='lighter';
      const ribbon=lin(0,0,W,0,['#f8b86433','#ff749733','#f64dde33','#8750ee32','#64c2ef35']);
      for(let j=-25;j<=25;j++)path(j,ribbon,j%6?.94:1.73);
      path(0,'#ffb39210',17);path(0,'#ff98ba22',7);path(0,'#ffd9caed',2.24);
      ctx.restore();
      const f=portrait?70:54;
      label(hh(at),X,Y-R-(portrait?104:24),f,'#fff2f8',W*.63,400);
      if(portrait)cutTitle(name,X,Y+R+97,W*.82,31,'#e7cbdc');
    }
    function horizon(){
      const horizon=H*.601,r=min(W*.213,H*.197)*(1+.036*lo);
      const sunX=X+W*.045*sin(.15*phase),sunY=H*(.566-.137*p);
      base(()=>{
        box(0,0,W,H,vert(0,horizon,['#10152c','#392d59','#a65368','#ff946e','#ffd595']));
        stars(253,Math.ceil(W*H/3950),.34);
        const gen=rng(8430);
        for(let j=0;j<128;j++){
          const x=W*gen(),y=H*(.12+gen()*.41),w=W*(.032+gen()*.193);
          box(x-w,y,w*2,gen()*3.4+.5,lin(x-w,y,x+w,y,['#f8a69800','#ffb08527','#f69c9100']));
        }
        grain(.6);shade('#0f0b185a');
      });
      haze(sunX,sunY,r*2.64,'#ff94644e');haze(sunX,sunY,r*1.54,'#ffc091a6');
      dot(sunX,sunY,r,vert(sunY-r,sunY+r,['#fff4c2','#ffe8a6','#ffc27e']));
      // Distant headlands drift at three depths.
      for(let j=0;j<5;j++){
        const k=.7+j*.43;
        ctx.beginPath();ctx.moveTo(0,horizon);
        for(let m=0;m<=194;m++){
          const t=m/194,a=t-.5,off=t*TAU+j*5.7+phase*.005*k;
          const rough=.097*cos(off*2)+.049*sin(off*6.23)+.011*sin(off*23.4)+.007*cos(off*44.2)+.004*sin(off*75.34);
          const b=max(.002,.124-.032*j+abs(a)*.38+rough);
          const h=b*pow(max(0,(abs(a)-.034-j*.006)*2.12),.59+j*.081);
          ctx.lineTo(t*W,horizon-H*h);
        }
        ctx.lineTo(W,horizon);ctx.closePath();color(['#d575699d','#a45463','#6b3957','#3e293f','#191932'][j]);
      }
      box(0,horizon,W,H-horizon,vert(horizon,H,['#fda475','#a3556a','#4e385b','#25253d','#13192d','#090e22']));
      box(0,horizon,W,H-horizon,lin(0,0,W,0,['#0f183eb0','#12162a16','#fe96510b','#16193214','#111732c0']));
      const gen=rng(1936);
      for(let j=0;j<600;j++){
        const z=gen(),y=horizon+(H-horizon)*z*z;
        const x=gen()*W+sin(phase*(.33+z)+j)*z*11;
        line(x,y,x+W*gen()*.061,y,gen()>.5?'#1d1b3d3b':'#ffb7a02b',.71+z*1.64);
      }
      for(let j=0;j<142;j++){
        const a=j/142,y=horizon+(H-horizon)*a*a;
        const size=r*(.89-.58*a+.17*sin(a*22-phase*2+j*.76)+.14*mi);
        const x=sunX+r*(.29*a*sin(phase*1.63+j*15.3)+.08*cos(phase+j));
        const op=(.64+.24*sin(j*9+phase*1.85+1.6*hi))*pow(1-a,1.3);
        line(x-size,y,x+size,y,'rgba(255,215,146,'+op+')',.8+a*2.4);
        line(x-size*.32,y,x+size*.22,y,'rgba(255,250,195,'+op+')',1.6+a*2);
      }
      for(let j=0;j<5;j++){
        const x=((.203+j*.036+phase*.0057)%1.21-.1)*W;
        const y=H*(.293+sin(j*3.72)*.021+.027*cos(j*2.46+phase*.44));
        const w=4.9+3.4*abs(sin(j*2.88)),v=w*(.21+.53*sin(phase*2.51+j*1.6));
        ctx.beginPath();ctx.moveTo(x-w,y-v);ctx.quadraticCurveTo(x-w*.4,y-v,x,y);ctx.quadraticCurveTo(x+w*.6,y-v,x+w,y-v*.82);color(null,'#1c1c37bb',1.78);
      }
      shade('#140e2b83');
    }
    const scenes=[vinyl,tape,spectrum,orbit,levels,relief,signal,horizon];
    function notify(){
      announce=false;
      if(typeof onFaceChange==='function')onFaceChange(mode,names[mode]);
    }
    function select(index){
      if(disposed||!Number.isInteger(index)||index<0||index>=scenes.length)return;
      elapsed=0;
      if(index===mode){if(announce)notify();return}
      fadeStart=null;fadeLength=0;
      if(painted&&!reduced?.matches&&pw&&ph&&pw===canvas.width&&ph===canvas.height){
        if(swap.width!==pw||swap.height!==ph){swap.width=pw;swap.height=ph}
        swapCtx.drawImage(canvas,0,0);
        fadeLength=980;
      }
      mode=index;fresh=true;peaks.fill(0);meters.set([lo,mi,hi]);notify();
    }
    function setAuto(on){if(!disposed){auto=!!on;elapsed=0}}
    function draw(nowMs,timeSeconds,durationSeconds,low,mid,high,trackTitle,playing){
      if(disposed||!canvas.width||!canvas.height)return;
      const now=Number.isFinite(nowMs)?nowMs:0;
      const tick=previous==null||paused?0:max(0,now-previous);
      if(previous!=null&&now<previous)fadeStart=null;
      previous=now;paused=!playing;frozen=!!reduced?.matches;
      dt=min(.12,tick/1000);
      if(!paused&&!frozen){
        phase+=tick/1000;
        if(auto&&(elapsed+=tick)>=18000){select((mode+1)%scenes.length);fadeLength=painted?1320:0}
      }
      const nextName=String(trackTitle||'').trim();
      if(name!==nextName){
        name=nextName;history.fill(0);cursor=record=0;fresh=true;
      }
      lo=unit(low);mi=unit(mid);hi=unit(high);
      if(frozen){lo=Math.round(lo*5)/5;mi=Math.round(mi*5)/5;hi=Math.round(hi*5)/5}
      if(!painted)meters.set([lo,mi,hi]);
      if(!paused&&!frozen){
        record+=dt;
        if(record>=.055){
          history[cursor]=.54*lo+.33*mi+.13*hi;cursor=(cursor+1)%history.length;record%=.055;
        }
      }
      at=max(0,Number(timeSeconds)||0);dur=max(0,Number(durationSeconds)||0);p=dur?unit(at/dur):0;
      if(!paused&&!frozen){
        feed=(feed+dt*.89/sqrt(.13+.54*(1-p)))%TAU;
        takeUp=(takeUp+dt*.89/sqrt(.13+.54*p))%TAU;
      }
      if(pw!==canvas.width||ph!==canvas.height){
        pw=canvas.width;ph=canvas.height;
        px=min(pw,ph)/720;W=pw/px;H=ph/px;X=W/2;Y=H/2;portrait=H>W;
        backdrop.width=pw;backdrop.height=ph;
        fresh=true;fadeStart=null;fadeLength=0;swap.width=swap.height=1;
      }
      ctx=main;ctx.save();
      try{
        ctx.setTransform(px,0,0,px,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
        ctx.lineCap='butt';ctx.lineJoin='round';
        scenes[mode]();
        if(frozen)fadeLength=0;
        if(fadeLength>0){
          if(fadeStart===null)fadeStart=now;
          const weight=unit((now-fadeStart)/fadeLength);
          if(weight<1){
            ctx.globalAlpha=1-ease(weight);ctx.drawImage(swap,0,0,W,H);
          }else{fadeLength=0;fadeStart=null}
        }
      }finally{main.restore()}
      painted=true;
      if(announce)notify();
    }
    function destroy(){
      if(disposed)return;disposed=true;onFaceChange=null;
      for(const src of [backdrop,swap,texture])src.width=src.height=1;
    }
    return {draw,select,setAuto,destroy};
  };
})();
