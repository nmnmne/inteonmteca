/* Eight animated faces for the same two decks. No secondary sound source. */
(() => {
  'use strict';
  const root = document.querySelector('#yard-dj-compact');
  const dj = window.DJEngine;
  if (!root || !dj) return;
  const panel = root.querySelector('.compact-display');
  const modes = [
    ['Винил', '#ff976e', '#301615', '#985046'],
    ['Магнитофон', '#efc77c', '#211a17', '#675340'],
    ['Спектр', '#7fe9f8', '#061d29', '#1d4963'],
    ['Орбита', '#ccb1ff', '#221736', '#684380'],
    ['Уровни', '#f0ce94', '#2c1f16', '#986440'],
    ['Рельеф', '#84e6bb', '#0a2423', '#196761'],
    ['Сигнал', '#f99bc9', '#27132b', '#753354'],
    ['Горизонт', '#ffc694', '#201c39', '#c46448']
  ];
  const pref = 'inteon.screens.1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(pref)) || {}; } catch {}
  let index = Number.isInteger(saved.face) && modes[saved.face] ? saved.face : 0;
  let open = saved.open !== false, auto = saved.auto !== false && !reduced.matches;
  const save = () => { try { localStorage.setItem(pref, JSON.stringify({ face:index, open, auto })); } catch {} };
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'faces-button';
  button.title = 'Восемь экранов плеера';
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-controls', 'player-faces');
  button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2" y="4" width="20" height="14" rx="3"/><path d="M7 11h2l2-4 2 7 2-3h2M8 21h8"/></svg><span>Экраны</span>';
  root.querySelector('.compact-credit').before(button);
  const el = document.createElement('div');
  el.id = 'player-faces';
  el.innerHTML = '<div class="faces-art" aria-hidden="true"><canvas></canvas><canvas></canvas></div>' +
    '<div class="faces-bar"><button class="faces-next" type="button" title="Следующий экран"></button>' +
    '<div class="faces-tabs" role="group" aria-label="Экран плеера">' +
    modes.map(([name],i) => '<button type="button" data-face="'+i+'" title="'+name+'" aria-label="'+name+'"><b></b></button>').join('') +
    '</div><button type="button" class="faces-auto" title="Плавная смена экранов" aria-label="Автосмена экранов">Смена</button>' +
    '<button type="button" class="faces-close" title="Скрыть экраны" aria-label="Скрыть экраны"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7l6 6 6-6"/></svg></button></div>';
  panel.prepend(el);
  const tabs = [...el.querySelectorAll('[data-face]')];
  const art = el.querySelector('.faces-art'), canvases = [...art.querySelectorAll('canvas')];
  const next = el.querySelector('.faces-next'), change = el.querySelector('.faces-auto');
  const screens = canvases.map(canvas => ({canvas, ctx:canvas.getContext('2d',{alpha:false}), face:index}));
  let live = 0, last = 0, since = performance.now(), clock = 0, fadeEnd = 0, frame;
  let w=0,h=0,ratio=1,gain=0,mid=0,air=0,left=0,right=0;
  const morphParts = [...panel.querySelectorAll(':scope > :is(#player-faces,.compact-decks,.compact-track,.compact-transport,.compact-wave)')];
  const moves = new Map();
  const spectrum = new Float32Array(84);
  const wave = new Float32Array(512);
  const tau=Math.PI*2;
  const time = x => Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');
  const clamp = x => Math.min(1,Math.max(0,x));
  const active = () => open && !root.hidden && !root.hasAttribute('data-ultra') && !document.hidden;
  function show(n, initial=false) {
    const before = !initial && !reduced.matches && panel.animate
      ? morphParts.map(part=>part.getBoundingClientRect()) : null;
    index = (n+8)%8;
    const [name,c,d,e] = modes[index];
    panel.style.setProperty('--face-color',c);
    panel.style.setProperty('--face-dark',d);
    panel.style.setProperty('--face-wash',e);
    root.dataset.screen = index;
    next.textContent = '0'+(index+1)+'  '+name;
    next.setAttribute('aria-label',name+'. Следующий экран');
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));
    since = performance.now();
    live ^= 1;
    screens[live].face=index;
    screens[live].canvas.classList.add('faces-on');
    screens[live^1].canvas.classList.remove('faces-on');
    fadeEnd = since + (reduced.matches || initial ? 0 : 1250);
    if(before){
      moves.forEach(a=>a.cancel());
      const after=morphParts.map(part=>part.getBoundingClientRect());
      morphParts.forEach((part,i)=>{
        const from=before[i], to=after[i];
        if(!to.width || !from.width || !to.height)return;
        const dx=from.x-to.x+(from.width-to.width)/2, dy=from.y-to.y+(from.height-to.height)/2;
        if(Math.abs(dx)+Math.abs(dy)<2)return;
        moves.set(part,part.animate([
          {transform:'translate('+dx+'px,'+dy+'px) scale('+from.width/to.width+','+from.height/to.height+')'},
          {opacity:part===el ? .84 : .28,offset:.36},
          {transform:'none',opacity:1}
        ],{duration:940,easing:'cubic-bezier(.36,.02,.18,1)'}));
      });
    }
    save();
    last=0;
  }
  function toggle() {
    button.setAttribute('aria-expanded',String(open));
    el.hidden = !open;
    if (open) show(index, true);
    else {delete root.dataset.screen; save();}
    root.dispatchEvent(new Event('screens-change'));
    schedule();
  }
  function setAuto(enabled) {
    auto=enabled;
    since=performance.now();
    change.setAttribute('aria-pressed',String(auto));
    save();
  }
  button.onclick = () => {open=!open; toggle();};
  el.querySelector('.faces-close').onclick=()=>{open=false;toggle();button.focus({preventScroll:true});};
  next.onclick=()=>show(index+1);
  change.onclick=()=>setAuto(!auto);
  tabs.forEach((b,i)=>b.onclick=()=>show(i));
  reduced.addEventListener('change',()=>{if(reduced.matches)setAuto(false);});
  let x0;
  art.addEventListener('pointerdown',e=>{x0=e.clientX;});
  art.addEventListener('pointerup',e=>{if(x0!=null && Math.abs(e.clientX-x0)>32)show(index+(e.clientX<x0?1:-1));x0=null;});
  function resize(){
    w=art.clientWidth;h=art.clientHeight;
    ratio=Math.min(2,devicePixelRatio||1);
    if(!w||!h)return;
    for(const {canvas} of screens){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    if(active()){
      const deck=dj.snapshot({meters:false})[root.dataset.side==='B'?'B':'A'];
      const t=reduced.matches?0:performance.now()/1000;
      paint(screens[live],deck,t);
      if(performance.now()<fadeEnd)paint(screens[live^1],deck,t);
    }
    last=0;
  }
  new ResizeObserver(resize).observe(art);
  function analyse(s){
    const a=dj.visuals?.analysis;
    const bins=a?.data;
    if(a){ a.analyser.getByteFrequencyData(bins);a.analyser.getFloatTimeDomainData(wave); }
    else wave.fill(0);
    let b=0,m=0,u=0;
    for(let i=0;i<84;i++){
      const target = a ? bins[Math.floor(i*.38+i*i*.028)]/255 || 0 : 0;
      const v=spectrum[i]=Math.max(target,spectrum[i]*.87);
      if(i<6)b+=v/6;else if(i<36)m+=v/30;else u+=v/48;
    }
    gain+=(b-gain)*.27;mid+=(m-mid)*.25;air+=(u-air)*.3;
    left+=(clamp(s.meters.left*1.35)-left)*.33;
    right+=(clamp(s.meters.right*1.35)-right)*.33;
  }
  function paint({ctx:g,face:k},s,t){
    const [,c,d,e]=modes[k], H=h, W=w, Y=h/2, X=w/2;
    const progress=clamp(s.time/(s.duration||1));
    const r=Math.min(H*.425,W*.204);
    const narrow=W<485;
    g.setTransform(ratio,0,0,ratio,0,0);
    const rect=(x,y,a,b,fill)=>{g.fillStyle=fill;g.fillRect(x,y,a,b);};
    const line=(x,y,x2,y2,stroke,width=1)=>{g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=stroke;g.lineWidth=width;g.stroke();};
    const circle=(x,y,radius,fill,stroke,width=1)=>{g.beginPath();g.arc(x,y,Math.max(.05,radius),0,tau);if(fill){g.fillStyle=fill;g.fill();}if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}};
    const label=(txt,x,y,size,color,align='left',max=W,weight=500,font='Consolas,monospace')=>{
      g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.font=weight+' '+size+'px '+font;g.fillText(txt,x,y,max);
    };
    const gradient=g.createRadialGradient(W*(.27+.1*Math.sin(t*.3)),H*.4,2,X,Y,W*.6);
    gradient.addColorStop(0,e);gradient.addColorStop(.63,d);gradient.addColorStop(1,'#0a0c11');
    rect(0,0,W,H,gradient);
    const stars=()=>{for(let i=1;i<=116;i++){
      rect(W*((Math.sin(i*12.23)*8+9+t*.001*(i%3))%1),H*((Math.cos(i*657.2)*8+9)%1),i%9?1:1.75,i%9?1:1.75,'rgba(255,244,218,'+(.35+.26*Math.cos(i+t))+')');
    }};
    const artist=s.track?.artist||'inteonmteca', title=s.track?.title||'Музыка';
    if(k===0){
      const x=Math.max(r+14,.23*W),y=Y;
      rect(0,0,W,H,'#0a0b0d48');
      circle(x+3,y+5,r+4,'#0a08089a');
      const shine=g.createConicGradient(.25,x,y);
      ['#0c0a10','#544d50','#151419','#070809','#514f54','#121216','#0c0a10'].forEach((a,i)=>shine.addColorStop(i/6,a));
      circle(x,y,r,shine,'#e4d3bb6b');
      for(let j=0;j<25;j++)circle(x,y,r*(.39+j*.0235),null,j%5?'#cecae01c':'#07080ae6',.8);
      g.save();g.translate(x,y);g.rotate(clock*.8);
      circle(0,0,r*.342,c);circle(0,0,r*.31,null,d,.8);
      label('inteonmteca',0,-r*.15,r*.082,d,'center',r*.48,700,'Segoe UI');
      label('0'+(root.dataset.side==='B'?2:1),0,r*.148,r*.096,d,'center');
      circle(0,0,r*.042,'#202024');g.restore();
      const p=x+r*.95;
      line(p,y-r*.77,p-r*.08,y+r*.045,'#201e22',6);line(p,y-r*.77,p-r*.08,y+r*.045,'#d7c8b7',3.3);
      line(p-r*.08,y+r*.045,p-r*(.2+.22*progress),y+r*.22,'#eee8df',3.6);
      circle(p,y-r*.77,r*.092,'#1c1c23','#dcc7ab',2);
      const tx=x+r*1.38,space=W-tx-16;
      label(artist.toUpperCase(),tx,H*.255,narrow?10:12,c,'left',space);
      label(title,tx,Y-.032*H,Math.min(32,space/9+7),'#fff4e6','left',space,650,'Segoe UI');
      const half=H*.65;
      for(let i=0;i<53;i++){const height=2+(H*.14)*(spectrum[i]*.92+.07*Math.sin(i/3));rect(tx+i*space/53,half-height/2,Math.max(1,space/53-2),height,i<53*progress?c:'#ffffff52');}
      label(time(s.time)+'   /   '+time(s.duration||0),tx,H*.826,12,'#efddca');
    }else if(k===1){
      const rad=Math.min(W*.15,H*.325),a=X-rad*1.38,b=X+rad*1.38;
      rect(0,0,W,H,'#0a090640');
      for(let i=0;i<W;i+=4)line(i,0,i,H,'#f8e98508');
      const y=Y-4;
      for(const [x,p] of [[a,1-progress],[b,progress]]){
        circle(x,y,rad,'#272120','#d6ae6e',1.8);
        circle(x,y,rad*(.44+.42*p),'#100d0b','#644a3c',2);
        g.save();g.translate(x,y);g.rotate(clock*(1.9-p*.7));
        for(let i=0;i<6;i++){g.rotate(tau/6);line(0,0,0,-rad*.89,'#d1b894',rad*.129);circle(0,-rad*.74,rad*.045,'#393636');}
        circle(0,0,rad*.34,'#c7b294','#342b24');circle(0,0,rad*.19,'#211d19',c);g.restore();
      }
      line(a,y+rad*.98,b,y+rad*.98,'#efd59ca0',1.6);
      label(time(s.time)+'  ▪  '+time(s.duration||0),X,H*.921,12,c,'center');
      if(!narrow){label('L',25,Y,14,c);label('R',W-25,Y,14,c,'right');}
    }else if(k===2){
      const n=narrow?32:62,dx=(W-36)/n;
      for(let i=0;i<7;i++)line(18,H*(.22+i*.107),W-18,H*(.22+i*.107),'#c9eeff15');
      for(let j=0;j<n;j++){
        const amp=spectrum[Math.floor(78*j/n)];
        for(let i=0;i<=Math.floor(amp*17);i++)rect(18+j*dx,.83*H-i*.035*H,dx*.79,.025*H,i>14?'#fda461':i>10?'#d8ffc5':c);
      }
      label('Hz    60       250         1k        4k        16k',18,H*.921,10,c,'left',W-35);
      label(title,18,H*.13,narrow?14:19,'#d1fbff','left',W*.63,600,'Segoe UI');
      label(time(s.time),W-18,H*.13,15,c,'right');
    }else if(k===3){
      stars();
      for(let i=0;i<10;i++){
        g.beginPath();g.ellipse(X,Y,(1.6+.055*i)*r,r*(.3+.16*Math.sin(.53*t+i*.41)+.13*mid),Math.sin(t*.24+i*.088)*.68,0,tau);
        g.strokeStyle=i===3?c:'#d6c3ff58';g.lineWidth=.8;g.stroke();
      }
      const planet=g.createRadialGradient(X-r*.13,Y-r*.18,.1,X,Y,r*.58);
      planet.addColorStop(0,'#ffecce');planet.addColorStop(.46,c);planet.addColorStop(.96,'#281b37');
      circle(X,Y,r*(.51+.068*gain),planet,'#ffeff866',1.4);
      circle(X+Math.cos(.74*t)*1.77*r,Y+Math.sin(.74*t)*r*.46,r*.065,'#fff0c4');
      label(time(s.time),W-14,H-16,13,c,'right');
    }else if(k===4){
      const pw=Math.min((W-32)*.5,1.71*H);
      for(const side of [-1,1]){
        const v=side<0?left:right,x=X+side*(pw*.5+4),y=H*.88,R=Math.min(pw*.59,H*.68);
        const paper=g.createLinearGradient(0,.15*H,0,.92*H);
        paper.addColorStop(0,'#c6a479');paper.addColorStop(.4,'#ffe4ae');paper.addColorStop(1,'#b49668');
        rect(x-pw/2,H*.1,pw,H*.8,paper);
        for(let i=0;i<=40;i++){
          const a=-.8+1.6*i/40,sn=Math.sin(a),cs=Math.cos(a),m=i%5?.968:.89;
          line(x+sn*R,y-cs*R,x+sn*R*m,y-cs*R*m,i<31?'#392e26':'#c1351f',i%5?.9:1.8);
          if(!(i%10))label(['−30','−15','−6','0','+3'][i/10],x+sn*R*.78,y-cs*R*.78,Math.max(9,Math.min(13,pw/17)),'#422a1b','center');
        }
        label((side<0?'L':'R')+'   VU',x,y-R*.365,12,'#30231b','center');
        const a=-.765+v*1.47;
        line(x,y,x+Math.sin(a)*R*1.06,y-Math.cos(a)*R*1.06,'#ae291d',2);
        circle(x,y,R*.087,'#140f0b');
      }
    }else if(k===5){
      stars();
      for(let j=0;j<27;j++){
        g.beginPath();
        for(let i=0;i<=104;i++){
          const x=i/104;
          const ridge=.18*Math.sin(t*.52+x*8+j*.08)+.11*Math.cos(x*13-j*.135+t*.41)+.064*Math.sin(x*31+t+j*.14);
          const sound=spectrum[Math.floor(x*79)]*.19;
          const y=H*(.49+j*.022+(ridge-sound)*(1-j*.03));
          if(i)g.lineTo(W*x,y);else g.moveTo(0,y);
        }
        g.strokeStyle=j%4?'#a1f4d686':c;g.lineWidth=j%4?.8:1.35;g.stroke();
        g.lineTo(W,H);g.lineTo(0,H);g.fillStyle=d;g.fill();
      }
      label(time(s.time),18,20,13,c);
    }else if(k===6){
      for(let i=0;i<W;i+=22)line(i,0,i,H,'#fad0e619');
      for(let i=Y%22;i<H;i+=22)line(0,i,W,i,'#fad0e619');
      for(let l=0;l<3;l++){
        g.beginPath();
        for(let i=0;i<=255;i++){
          const x=i/255;
          const y=Y+H*(wave[2*i]*(.42-.08*l)+.105*Math.sin(x*9+t+l*.5)*Math.sin(Math.PI*x)*(.6+air));
          if(i)g.lineTo(x*W,y);else g.moveTo(x*W,y);
        }
        g.strokeStyle=[c,'#febf6888','#ccabff66'][l];g.lineWidth=l?.9:2;g.stroke();
      }
      label(time(s.time),X,H*.18,H*.204,'#ffe7f1','center',W*.72,400);
      label(artist+'   /   '+title,X,H*.86,12,c,'center',W*.87);
    }else{
      const sky=g.createLinearGradient(0,0,0,H);
      sky.addColorStop(0,'#151931');sky.addColorStop(.45,'#ad5364');sky.addColorStop(.66,'#ffb677');sky.addColorStop(.671,'#433156');sky.addColorStop(1,'#0d1328');
      rect(0,0,W,H,sky);stars();
      circle(X,H*(.57-.12*progress),H*(.24+.023*gain),'#ffdf9a');
      for(let i=0;i<3;i++){g.beginPath();g.moveTo(0,.67*H);
        for(let j=0;j<=120;j++){let x=j/120;g.lineTo(x*W,H*(.66-Math.abs(x-.5)*(.32+.24*Math.cos(17*x+i*2.7+t*.03)+.055*Math.cos(83*x+i))+.021*i));}
        g.lineTo(W,H*.675);g.closePath();g.fillStyle=['#a24e59','#60364b','#251e36'][i];g.fill();
      }
      rect(0,.67*H,W,.34*H,'#171830');
      for(let i=0;i<36;i++){const p=i/36,span=H*(.22+.07*Math.sin(i*26+t*1.7)+.035*mid)*(1-p*.65);
        line(X-span,H*(.68+.32*p),X+span,H*(.68+.32*p),'rgba(255,190,126,'+(.6-p*.56)+')',1+p);}
      label(time(s.time),W-18,H-18,13,c,'right');
    }
    rect(0,H-2,W*progress,2,c);
  }
  function draw(now){
    frame=0;
    if(!active() || !w || !h)return;
    if(now-last>(reduced.matches?95:32)){
      const s=dj.snapshot(),deck=s[root.dataset.side==='B'?'B':'A'];
      const dt=Math.min(.09,(now-last)/1000);
      if(deck.playing)clock+=dt;
      analyse(s);
      if(auto && now-since>18000 && !root.matches(':active') && !root.querySelector('[popover]:popover-open,button:focus-visible')){
        show(index+1);
      }
      const tt=reduced.matches?0:now/1000;
      paint(screens[live],deck,tt);
      if(now<fadeEnd)paint(screens[live^1],deck,tt);
      last=now;
    }
    frame=requestAnimationFrame(draw);
  }
  function schedule(){
    cancelAnimationFrame(frame);frame=0;
    if(active()){
      resize();since=performance.now();frame=requestAnimationFrame(draw);
    }
  }
  new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['hidden','data-ultra','data-side']});
  document.addEventListener('visibilitychange',schedule);
  window.addEventListener('yard-app-visibility',schedule);
  window.addEventListener('yard-dj-mode',schedule);
  setAuto(auto);
  toggle();
})();
