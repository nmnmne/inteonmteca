(() => {
"use strict";
const album = window.INTEON_ALBUM.map(t=>({...t, genre:t.artist, caption:[t.artist,t.title].filter(Boolean).join(" — ")}));
const $=id=>document.getElementById(id);
const art=$("art"),screenBox=$("screen"),query=$("query"),songs=$("songs"),rows=[];
const pad=n=>String(n).padStart(2,"0");
function clock(n){n=Math.max(0,Math.floor(n||0));return (n>=3600?Math.floor(n/3600)+":"+pad(Math.floor(n/60)%60):Math.floor(n/60))+":"+pad(n%60)}
function countLabel(n){return n+(n===1?" track":" tracks")}
const norm=s=>s.toLocaleLowerCase("en").trim();
function decorate(el,icon,label,key=""){
  el.querySelector("use").setAttribute("href","#i-"+icon);
  el.setAttribute("aria-label",label);el.title=label+key;
}
function cover(i){
  // A deterministic moonlit water print for tracks without a separate image.
  const tone=["#eeae80","#bab7e4","#96c8c0","#c1a8cd","#e2bf8e"][i%5];
  let seed=365*i+8;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const cx=280+Math.round(155*rand());
  let s='<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#11131f"/><stop offset="0.62" stop-color="'+tone+'"/><stop offset=".621" stop-color="#343644"/><stop offset="1" stop-color="#10121f"/></linearGradient><radialGradient id="b"><stop stop-color="#ffefe0"/><stop offset="1" stop-color="#ffe4c1" stop-opacity="0"/></radialGradient></defs><rect width="800" height="800" fill="url(#a)"/>';
  for(let n=0;n<100;n++)s+='<circle cx="'+Math.floor(rand()*800)+'" cy="'+Math.floor(rand()*405)+'" r="'+(n%4===0?1.5:.7)+'" fill="white" opacity=".58"/>';
  s+='<circle cx="'+cx+'" cy="352" r="248" opacity=".62" fill="url(#b)"/><circle cx="'+cx+'" cy="352" r="90" fill="#ffead2"/>';
  for(let n=0;n<3;n++){
    let p="M0 496";
    for(let x=0;x<=820;x+=20)p+="L"+x+" "+Math.round(447+14*n+Math.sin(x/54+n*3)*11+rand()*12-75*Math.pow(Math.abs(x-365)/435,2));
    s+='<path d="'+p+'L800 496Z" fill="'+["#37323f","#2a2935","#191a25"][n]+'"/>';
  }
  for(let n=0;n<660;n++){
    let y=Math.floor(rand()*304),width=Math.round(3+rand()*46),x=Math.floor(rand()*800);
    s+='<rect x="'+x+'" y="'+(496+y)+'" width="'+width+'" height="'+(n%5?1:2)+'" fill="'+(Math.abs(cx-x)<42+rand()*y*.59?tone:"#aaaacb")+'" opacity="'+(Math.abs(cx-x)<40+y*.28?".43":".10")+'"/>';
  }
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s+'</svg>');
}
const fallback=new Map();
function artwork(i){
  if(album[i].poster)return album[i].poster;
  if(!fallback.has(i))fallback.set(i,cover(i));
  return fallback.get(i);
}
const overlayModes=["cinema","ai","video"];
const modeButtons=Array.from(document.querySelectorAll("button[data-mode]"));
let current=0,mode="audio",preference="audio",media=null,playing=false,desired=false,repeat=false,muted=false,volume=.78,requested=0;
let idleTimer,messageTimer;
function message(text,clear=false){
  clearTimeout(messageTimer);$("alert").textContent=text;
  if(clear)messageTimer=setTimeout(()=>$("alert").textContent="",4500);
}
// Use a single luminance mask for RGB. Keep a broad shoulder below tiny white glints.
function setCoverLight([black, knee, peak] = [6, 164, 215]){
  function ramp(v){
    v = Math.max(0, Math.min(1, v));
    return v*v*(3-2*v);
  }
  const shadows = [], highlights = [];
  for(let y=0;y<256;y++){
    shadows.push(ramp((y-black)/(black<=6 ? 2.75 : Math.min(14, 6+black*.45))).toFixed(4));
    const shimmer = ramp((y-knee)/(peak-knee));
    const pin = ramp((y-peak+3)/13);
    const lift = shimmer*Math.max(0, 241-y)/255;
    highlights.push((lift+(1-lift)*pin).toFixed(4));
  }
  for(const [name,values] of [["shadow-mask",shadows],["glint-mask",highlights]]){
    const table = values.join(" ");
    for(const channel of $(name).children)channel.setAttribute("tableValues",table);
  }
}
function showArtwork(i){
  setCoverLight(album[i].tone);
  const src=artwork(i);
  art.src=src;$("ambient").src=src;
  art.alt="Cover for "+album[i].title;
}
function badArt(i){
  if(!album[i].poster)return;
  album[i].poster="";rows[i].querySelector("img").src=artwork(i);
  if(current===i)showArtwork(i)
}
art.addEventListener("error",()=>badArt(current));
function albumTime(){
  const n=Math.round(album.reduce((n,t)=>n+t.duration,0)/60);
  $("runtime").textContent=n?((n>=60?Math.floor(n/60)+" hr ":"")+(n%60?n%60+" min":"")).trim():"";
}
$("count").textContent=countLabel(album.length);
albumTime();
album.forEach((t,i)=>{
  const li=document.createElement("li"),row=document.createElement("button");
  row.className="row";row.title=t.caption;row.setAttribute("aria-label","Track "+t.number+". "+t.caption);
  row.innerHTML='<span class="number tabular" aria-hidden="true"><span class="num"></span><svg class="cue"><use href="#i-play"/></svg><span class="meter"><i></i><i></i><i></i></span></span><img alt=""><span class="copy"><span class="song"></span><span class="genre"></span></span><svg class="video" aria-hidden="true"><use href="#i-film"/></svg><time></time>';
  row.querySelector(".num").textContent=pad(t.number);
  row.querySelector(".song").textContent=t.title;
  const g=row.querySelector(".genre");g.hidden=!t.genre;g.textContent=t.genre;
  row.querySelector(".video").style.display=overlayModes.some(k=>t[k])?"":"none";
  row.querySelector("time").textContent=t.duration?clock(t.duration):"–:–";
  li.append(row);songs.append(li);rows.push(row);
  const thumb=row.querySelector("img");thumb.loading=i<10?"eager":"lazy";
  thumb.addEventListener("error",()=>badArt(i));thumb.src=artwork(i);
  row.onclick=()=>{if(current===i)toggle();else choose(i,true);if(scene==="forest")forestList(false)};
});
function search(){
  const s=norm(query.value);let n=0;
  album.forEach((t,i)=>{
    const fits=!s||norm(pad(t.number)+" "+t.title+" "+t.genre).includes(s);
    rows[i].parentNode.hidden=!fits;if(fits)n++;
  });
  $("empty").hidden=n!==0;$("results").textContent=countLabel(n)+" found";
}
query.oninput=search;
$("clear").onclick=()=>{query.value="";search();query.focus()};
function focusRow(row,dir){
  let i=rows.indexOf(row)+dir;
  while(i>=0&&i<rows.length){if(!rows[i].parentNode.hidden){rows[i].focus();return}i+=dir}
}
query.onkeydown=e=>{
  if(e.key==="ArrowDown"){e.preventDefault();focusRow(null,1)}
  if(e.key==="Enter"){const el=rows.find(row=>!row.parentNode.hidden);if(el){el.focus();el.click()}}
};
songs.onkeydown=e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();focusRow(e.target.closest(".row"),e.key==="ArrowDown"?1:-1)}
};
function showDetails(){
  const t=album[current],lines=[];
  lines.push("FLAC · 24-bit · 48 kHz · Stereo");

  if(t.lufs!==null)lines.push("Loudness "+t.lufs.toLocaleString("en",{maximumFractionDigits:1})+" LUFS");
  const detail=$("detail");detail.replaceChildren();
  const heading=document.createElement("strong");heading.textContent=t.title;detail.append(heading);
  for(const s of lines){let d=document.createElement("div");d.textContent=s;detail.append(d)}
  $("info").hidden=!lines.length;
}
function info(open){$("info").setAttribute("aria-expanded",String(open));$("detail").hidden=!open}
$("info").onclick=()=>info($("detail").hidden);
document.addEventListener("click",e=>{if(!e.target.closest("#info,#detail"))info(false)});
const canvas=$("sky"),ctx=canvas.getContext("2d",{alpha:false});
const AC=window.AudioContext||window.webkitAudioContext;
const canAnalyze=Boolean(AC)&&/^https?:$/.test(location.protocol);
const lessMotion=matchMedia("(prefers-reduced-motion: reduce)");
let audioContext=null,source=null,analyser=null,bins=null,analyzed=null,liveUnavailable=false;
let film=null,requestID=0,lastPaint=-1,levels=[0,0,0],lastSongTime=-1;
const clipEffects=window.createClipMilkDrop?.($("filmLayer"),lessMotion);
function updateClip(){
  if(!media || scene!=="album" || mode==="live")return;
  clipEffects?.sync(film||media,analyzed===media?source:null,playing&&!media.paused&&!media.seeking);
}
lessMotion.addEventListener("change",()=>{
  if(playing&&!lessMotion.matches)prepareAnalyser();
  updateClip();
});
function available(t,k){
  if(k==="live")return !!ctx&&(!!t.spectrum?.length||(canAnalyze&&!liveUnavailable));
  return !!t[k];
}
function updateMode(){
  const t=album[current];
  for(const button of modeButtons){
    const k=button.dataset.mode;
    button.hidden=!available(t,k);
    button.setAttribute("aria-pressed",String(k===mode));
  }
  $("creditbar").hidden=mode!=="cinema";
  $("face-tools").hidden=mode!=="live";
  $("fscredit").hidden=mode!=="cinema"||!t.vidsplay;
  $("creditbar").querySelector("a").hidden=!t.vidsplay;
  $("credits").hidden=!(mode==="cinema"&&t.credits);

  rows[current].querySelector(".video").style.display=overlayModes.some(k=>t[k])?"":"none";
  canvas.hidden=mode!=="live";
  art.hidden=mode==="live"||!!(film&&film.style.opacity==="1");
  awake();
}
// FLAC is the only clock and the only audible source. Video switches, seeks
// and decode failures cannot stop it or start a second soundtrack.
function removeFilm(){
  clipEffects?.clear();
  const prev=film;film=null;
  if(prev){prev.pause();prev.removeAttribute("src");prev.load();prev.remove()}
}
function failedFilm(v){
  if(film!==v)return;
  album[current][mode]="";removeFilm();mode="audio";updateMode();
  message("Video unavailable. FLAC audio is still playing.",true);
}
function syncFilm(force=false){
  const v=film;
  if(!v){updateClip();return}
  if(!media||v.readyState<1||v.error||!Number.isFinite(v.duration))return;
  const time=position(),target=Math.min(time,Math.max(0,v.duration-.045));
  const drift=target-v.currentTime;
  const play=playing&&!media.paused&&!media.seeking&&media.readyState>=3&&time<v.duration-.04;
  if(force||(!v.seeking&&Math.abs(drift)>(play?.16:.035))){
    if(Math.abs(drift)>.015)v.currentTime=target;
  }
  const rate=play&&Math.abs(drift)>.035?1+Math.max(-.04,Math.min(.04,drift*.36)):1;
  if(Math.abs(v.playbackRate-rate)>.002)v.playbackRate=rate;
  if(play&&v.paused)v.play().catch(e=>{if(e.name!=="AbortError"&&e.name!=="NotAllowedError")failedFilm(v)});
  else if(!play&&!v.paused)v.pause();
  if(v.readyState>=2&&!v.seeking&&v.style.opacity!=="1"){
    v.style.opacity="1";art.hidden=true;
  }
  updateClip();
}
function attachFilm(){
  const v=document.createElement("video");film=v;
  v.muted=true;v.defaultMuted=true;v.volume=0;
  v.playsInline=true;v.preload=desired?"auto":"metadata";v.disablePictureInPicture=true;
  v.style.opacity="0";
  for(const e of ["loadedmetadata","loadeddata","canplay","seeked","playing"]){
    v.addEventListener(e,()=>{if(v===film)syncFilm(e==="loadedmetadata")});
  }
  for(const e of ["pause","waiting","seeking","ended","resize"]){
    v.addEventListener(e,()=>{if(v===film)updateClip()});
  }
  v.addEventListener("error",()=>failedFilm(v));
  $("filmLayer").replaceChildren(v);
  v.dataset.scene=mode;
  v.src=album[current][mode];
}
function detachAnalyser(){
  if(source)source.disconnect();
  if(analyser)analyser.disconnect();
  source=analyser=bins=analyzed=null;
}
function prepareAnalyser(){
  // File URLs can be opaque origins. Routing local FLAC through a media
  // element node can permanently mute it, so use the inline data there.
  const needsSound=()=>mode==="live"||!!(scene==="album"&&clipEffects&&!lessMotion.matches);
  if(!canAnalyze||liveUnavailable||!needsSound()||!media)return;
  const el=media;
  const fail=()=>{
    if(el!==media)return;
    liveUnavailable=true;
    if(mode==="live"&&!album[current].spectrum?.length){
      setView("audio");
      message("Your browser blocked the visualizer. FLAC audio is still available.",true);
    }
    updateMode();
  };
  try{
    if(!audioContext)audioContext=new AC();
    const wire=()=>{
      if(media!==el||!needsSound()||analyzed===el||audioContext.state!=="running")return;
      if(new URL(el.src,location.href).origin!==location.origin){fail();return}
      const node=audioContext.createAnalyser();
      node.fftSize=2048;node.smoothingTimeConstant=.72;node.minDecibels=-85;node.maxDecibels=-17;
      bins=new Uint8Array(node.frequencyBinCount);
      const input=audioContext.createMediaElementSource(el);
      input.connect(audioContext.destination);
      input.connect(node);
      analyzed=el;source=input;analyser=node;
      updateClip();
    };
    if(audioContext.state==="running")wire();
    else audioContext.resume().then(wire).catch(fail);
  }catch{fail()}
}
function bands(t){
  if(analyzed===media&&analyser&&audioContext.state==="running"&&playing&&!media.paused&&!media.seeking){
    analyser.getByteFrequencyData(bins);
    if(bins.some(x=>x)){
      const hz=audioContext.sampleRate/analyser.fftSize;
      return [[30,190],[190,2600],[2600,15000]].map(([low,high],k)=>{
        const p=Math.max(1,Math.floor(low/hz)),q=Math.min(Math.ceil(high/hz),bins.length);
        let sum=0,peak=0;
        for(let i=p;i<q;i++){const a=bins[i]/255;sum+=a*a;peak=Math.max(peak,a)}
        return Math.min(1,(.58*Math.sqrt(sum/Math.max(1,q-p))+.42*peak)*[1.1,1.3,1.55][k]);
      });
    }
  }
  const data=album[current].spectrum;
  if(!data?.length)return [0,0,0];
  const pos=Math.min(data.length-1,Math.max(0,t*10)),i=Math.floor(pos),f=pos-i,a=data[i],b=data[i+1]||a;
  return a.map((v,k)=>(v+(b[k]-v)*f)/255);
}
function drawSky(stamp,reset=false){
  if(mode!=="live"||!ctx)return;
  const dpr=Math.min(devicePixelRatio||1,2,1650/Math.max(1,canvas.clientWidth));
  const w=Math.max(2,Math.round(canvas.clientWidth*dpr)),h=Math.max(2,Math.round(canvas.clientHeight*dpr));
  if(canvas.width!==w||canvas.height!==h){
    canvas.width=w;canvas.height=h;
  }
  const t=position(),quiet=lessMotion.matches;
  const delta=Math.min(.12,Math.max(.001,(stamp-lastPaint)*.001));
  const target=bands(t);
  for(let k=0;k<3;k++){
    const fast=target[k]>levels[k]?19:7;
    levels[k]+= (target[k]-levels[k])*(reset||Math.abs(lastSongTime-t)>.42?1:1-Math.exp(-delta*fast));
  }
  lastPaint=stamp;lastSongTime=t;
  if(forest)forest.setSound(...levels);
  else screens.draw(stamp,t,duration(),...levels,album[current].title,playing);
}
function loop(stamp){
  requestID=0;
  if(mode!=="live"||document.hidden)return;
  if(stamp-lastPaint>=(lessMotion.matches?145:28))drawSky(stamp);
  if(playing||performance.now()<glideEnd)requestID=requestAnimationFrame(loop);
}
function animation(redraw=false){
  if(requestID)cancelAnimationFrame(requestID);requestID=0;
  if(mode!=="live"||document.hidden)return;
  if(redraw)drawSky(performance.now(),true);
  if(playing||performance.now()<glideEnd)requestID=requestAnimationFrame(loop);
}
if(window.ResizeObserver)new ResizeObserver(()=>animation(true)).observe(screenBox);
else window.addEventListener("resize",()=>animation(true));
document.addEventListener("visibilitychange",()=>{animation(true);if(!document.hidden)syncFilm(true);else updateClip()});
function setView(kind){
  removeFilm();
  mode=kind;updateMode();
  if(overlayModes.includes(mode)){
    attachFilm();
    if(playing)prepareAnalyser();
  }
  else if(mode==="live" || playing)prepareAnalyser();
  updateClip();
  animation(true);
}
function updateLabels(){
  const t=album[current];
  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata=new MediaMetadata({
      title:t.title, artist:t.artist||'inteonmteca', album:'inteonmteca',
      artwork:[{src:new URL(t.poster,location.href).href,type:'image/jpeg'}]
    });
  }
  $("trackTitle").textContent=t.title;$("trackTitle").title=t.title;
  $("forest-track").querySelector("small").textContent=pad(t.number)+" · "+(t.artist||"inteonmteca");
  $("forest-track").querySelector("strong").textContent=t.title;
  $("genre").textContent=t.genre;$("genre").hidden=!t.genre;
  $("position").textContent=pad(t.number);
  $("mobileTitle").textContent=pad(t.number)+"   /   "+t.caption;
  rows.forEach((r,i)=>{
    r.classList.remove("live");if(i===current)r.setAttribute("aria-current","true");else r.removeAttribute("aria-current");
  });
  const row=rows[current];
  if(songs.scrollHeight>songs.clientHeight+1&&!row.parentNode.hidden){
    const a=row.getBoundingClientRect(),b=songs.getBoundingClientRect();
    if(a.bottom>b.bottom)songs.scrollTop+=a.bottom-b.bottom;
    if(a.top<b.top)songs.scrollTop-=b.top-a.top;
  }
  showDetails();info(false);showArtwork(current);updateMode();
}
function progress(el,value,total){
  el.max=String(total||1);el.value=String(Math.min(Math.max(0,value),total||1));
  el.style.setProperty("--progress",100*Number(el.value)/(total||1)+"%");
}
function position(){
  return (media&&media.readyState>=1&&Number.isFinite(media.currentTime))?media.currentTime:requested;
}
function duration(){
  return media&&Number.isFinite(media.duration)&&media.duration>0?media.duration:album[current].duration;
}
function timeUI(t=position()){
  const d=duration();
  $("elapsed").textContent=$("fsTime").textContent=clock(t);
  $("total").textContent=clock(d);
  for(const el of [$("seek"),$("fsseek")]){
    progress(el,t,d);el.disabled=!d;
    el.setAttribute("aria-valuetext",clock(t)+" of "+clock(d));
  }
}
function seek(t){
  requested=Math.max(0,Math.min(duration()||0,t));
  if(media&&media.readyState>=1)media.currentTime=requested;
  timeUI(requested);syncFilm(true);animation(true);
}
for(const id of ["seek","fsseek"])$(id).oninput=e=>seek(Number(e.target.value));
function soundUI(){
  if(media){media.volume=volume;media.muted=muted}
  const off=muted||volume===0;
  decorate($("mute"),off?"mute":"volume",off?"Unmute":"Mute"," · M");
  progress($("volume"),off?0:volume,1);
  $("volume").setAttribute("aria-valuetext",Math.round((off?0:volume)*100)+"%");
}
$("volume").oninput=e=>{volume=Number(e.target.value);muted=false;soundUI()};
$("mute").onclick=()=>{if(!volume){volume=.65;muted=false}else muted=!muted;soundUI()};
function awake(){
  clearTimeout(idleTimer);screenBox.classList.remove("idle");
  if(playing&&mode!=="audio")idleTimer=setTimeout(()=>screenBox.classList.add("idle"),2600);
}
function status(on){
  playing=on;screenBox.classList.toggle("playing",on);awake();
  const label=on?"Pause":"Play";
  for(const el of [$("play"),$("fsplay"),$("hit")]){
    decorate(el,on?"pause":"play",label," · Space");el.classList.toggle("pause",on);
  }
  rows[current].classList.toggle("live",on);
  document.title=on?album[current].title+" — inteonmteca":"inteonmteca";
  syncFilm();animation();
}
function start(){
  const el=media;if(!el)return;
  if(el.error){load(mode,position(),true);return}
  if(el.ended)seek(0);
  desired=true;message("");
  prepareAnalyser();
  if(audioContext?.state==="suspended")audioContext.resume().catch(()=>{});
  const p=el.play();
  if(p)p.catch(e=>{
    if(el!==media||e.name==="AbortError")return;
    if(el.error){failure(el);return}
    desired=false;status(false);message("Press Play again to start.",true)
  })
}
function toggle(){
  if(!media)return;
  if(!media.paused||desired){desired=false;media.pause();status(false)}
  else start()
}
function failure(el){
  if(el!==media)return;
  desired=false;status(false);
  message("Track unavailable. Check your connection and press Play again.")
}
function load(kind,at,play){
  const old=media;media=null;desired=false;
  removeFilm();detachAnalyser();
  if(old){old.pause();old.removeAttribute("src");old.load();old.remove()}
  mode=kind;requested=at;
  status(false);message("");
  const el=document.createElement("audio");
  media=el;el.preload="metadata";el.autoplay=false;
  const on=(name,fn)=>el.addEventListener(name,()=>{if(media===el)fn()});
  on("loadedmetadata",()=>{
    if(Number.isFinite(el.duration)){
      album[current].duration=el.duration;rows[current].querySelector("time").textContent=clock(el.duration);albumTime();
    }
    if(requested>0)el.currentTime=Math.max(0,Math.min(requested,Math.max(0,duration()-.02)));
    timeUI();syncFilm(true);animation(true);
  });
  on("timeupdate",()=>{if(el.readyState>=1){requested=el.currentTime;timeUI();syncFilm()}});
  on("play",()=>{desired=true;status(true)});
  on("playing",()=>{syncFilm(true);animation()});
  on("seeked",()=>{syncFilm(true);animation(true)});
  on("seeking",()=>{if(film)film.pause()});
  on("waiting",()=>{if(film)film.pause()});
  on("pause",()=>{if(!el.ended){desired=false;status(false)}});
  on("error",()=>failure(el));
  on("ended",()=>{
    desired=false;
    if(current+1<album.length||repeat)choose((current+1)%album.length,true);
    else{status(false);timeUI(duration())}
  });
  $("media").replaceChildren(el);
  soundUI();timeUI(at);el.src=album[current].audio;
  setView(kind);
  if(play)start()
}
function choose(i,play){
  current=(i+album.length)%album.length;
  mode=available(album[current],preference)?preference:"audio";
  updateLabels();load(mode,0,play)
}
function switchMode(kind){
  if(!available(album[current],kind))return;
  preference=kind;
  if(mode!==kind){message("");setView(kind)}
}
for(const button of modeButtons)button.onclick=()=>switchMode(button.dataset.mode);
$("play").onclick=$("fsplay").onclick=$("hit").onclick=toggle;
$("next").onclick=$("fsnext").onclick=()=>choose(current+1,true);
$("prev").onclick=()=>choose(current-1,true);
$("repeat").onclick=()=>{repeat=!repeat;$("repeat").setAttribute("aria-pressed",String(repeat))};
$("mobileTitle").onclick=()=>window.scrollTo(0,0);
function fullState(){return document.fullscreenElement||document.webkitFullscreenElement}
function full(){
  try{
    const p=fullState()?(document.exitFullscreen||document.webkitExitFullscreen).call(document):
      (screenBox.requestFullscreen||screenBox.webkitRequestFullscreen).call(screenBox);
    if(p)p.catch(()=>message("Full screen is unavailable.",true));
  }catch{message("Full screen is unavailable.",true)}
}
$("full").hidden=!(screenBox.requestFullscreen||screenBox.webkitRequestFullscreen);
$("full").onclick=full;
for(const n of ["fullscreenchange","webkitfullscreenchange"])document.addEventListener(n,()=>{
  decorate($("full"),fullState()?"exit":"full",fullState()?"Exit full screen":"Full screen"," · F");awake()
});
for(const n of ["pointermove","pointerdown","focusin"])screenBox.addEventListener(n,awake);
document.addEventListener("keydown",e=>{
  if(sheet.open||door.open||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return;
  if(scene==="forest"&&e.key>="1"&&e.key<="5")return;
  if(scene==="forest"&&e.code==="Slash")forestList(true);
  if(e.key==="Escape"){info(false);if(e.target===query){query.value="";search();query.blur()}return}
  if(e.target.tagName==="INPUT")return;
  if(e.key>="1"&&e.key<="5"&&e.key.length===1){
    const b=modeButtons[Number(e.key)-1];
    if(b&&!b.hidden){e.preventDefault();b.click();awake()}
    return;
  }
  if(e.code==="Space"&&e.target.tagName==="BUTTON")return;
  if(e.repeat&&["Space","KeyM","KeyF"].includes(e.code))return;
  switch(e.code){
    case "Space": toggle();break;
    case "ArrowLeft":seek(position()-5);break;
    case "ArrowRight":seek(position()+5);break;
    case "KeyM":$("mute").click();break;
    case "KeyF":full();break;
    case "Slash":if(!fullState())query.focus();break;
    default:return
  }
  e.preventDefault();awake()
});
const sheet=$("credits-sheet"),door=$("yard-door"),world=$("world"),panel=$("track-panel");
const subs=window.INTEON_FOOTAGE;
function sourceLink(name,url){
  const a=document.createElement("a");a.textContent=name;a.href=url;
  a.target="_blank";a.rel="noopener noreferrer";return a;
}
$("credits").onclick=e=>{
  e.preventDefault();
  $("sources").replaceChildren();
  for(const id of album[current].credits||[]){
    const s=subs[id],li=document.createElement("li"),author=document.createElement("div");
    author.textContent=s.author;
    const license=s.license.includes('creativecommons.org/licenses/by/')?'CC BY '+s.license.split('/by/')[1].replace('/',''):
      s.license.includes('/zero/')?'CC0':'Terms of use';
    li.append(sourceLink(s.title,s.source),author,sourceLink(license,s.license));
    if(s.credit&&s.credit!==s.author){const more=document.createElement('div');more.textContent=s.credit;li.append(more)}
    $("sources").append(li);
  }
  sheet.showModal()
};
sheet.addEventListener("click",e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()}});
const faceNames=["Vinyl","Tape","Spectrum","Orbit","Meters","Terrain","Signal","Horizon"];
let glideEnd=0;
const tabs=faceNames.map((name,i)=>{
  const b=document.createElement("button");b.type="button";b.title=name;b.setAttribute("aria-label",name);
  b.onclick=()=>{screens.select(i);glideEnd=performance.now()+1400;animation(true)};$("face-tabs").append(b);return b
});
function selected(i,name){
  tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  $("face-title").textContent=name;
}
const screens=window.makeAlbumScreens(canvas,selected);
const auto=$("face-auto");
function rotate(on){screens.setAuto(on);auto.setAttribute('aria-pressed',String(on))}
rotate(!lessMotion.matches);selected(0,faceNames[0]);
auto.onclick=()=>rotate(auto.getAttribute("aria-pressed")!=="true");
let iframe=null,forest=null,scene="album",previous="audio",yardTookOver=false;
function forestList(on){
  document.body.classList.toggle("show-list",on);
  $("open-list").setAttribute("aria-expanded",String(on));
  panel.inert=scene==="forest"&&!on;
  if(on){query.focus({preventScroll:true});rows[current].scrollIntoView({block:"nearest"})}
}
function switchScene(){
  const target=location.hash==="#yard"?"yard":location.hash==="#forest"?"forest":"album";
  if(scene===target)return;
  if(scene==="yard"){
    if(iframe){
      try{
        const s=iframe.contentWindow.DJEngine?.snapshot({meters:false});
        const d=s?.A.playing?s.A:s?.B.playing?s.B:yardTookOver?s?.A:null;
        const ix=d?album.findIndex(t=>t.audio===d.track?.audio):-1;
        if(ix>=0){
          if(current!==ix)choose(ix,false);
          if(Math.abs(position()-d.time)>.04)seek(d.time);
          if(d.playing)start()
        }
      }catch{}
      iframe.remove();iframe=null;
    }
    door.close()
  }
  if(scene==="forest"){
    forest?.destroy();forest=null;
    world.hidden=true;
    document.body.classList.remove("in-forest");
    $("island").width=1;
  }
  scene=target;forestList(false);
  if(target==="yard"){
    previous=preference;yardTookOver=false;
    clipEffects?.clear();
    if(mode!=="audio")setView("audio");
    preference="audio";
    iframe=document.createElement("iframe");iframe.src="courtyard.html";
    iframe.title="inteonmteca courtyard";iframe.allow="autoplay; fullscreen";
    door.append(iframe);door.showModal();
  } else if(target==="forest"){
    world.hidden=false;document.body.classList.add("in-forest");
    forest=window.createRainforest($("island"));
    preference="live";setView("live");updateLabels();
    $("back-home").focus({preventScroll:true})
  } else {
    preference=previous;
    setView(available(album[current],preference)?preference:"audio");
    $("door-key").focus({preventScroll:true})
  }
}
window.addEventListener("hashchange",switchScene);
door.addEventListener("cancel",e=>{e.preventDefault();location.hash="album"});
$("open-list").onclick=()=>forestList(!document.body.classList.contains("show-list"));
$("island").addEventListener("pointerdown",()=>forestList(false));
window.addEventListener("keydown",e=>{
  if(scene==="forest"&&e.key==="Escape"&&e.target!==query){
    if(document.body.classList.contains("show-list"))forestList(false);
    else location.hash="album"
  }
});
window.addEventListener("message",e=>{
  if(e.origin!==location.origin||!iframe||e.source!==iframe.contentWindow)return;
  if(e.data?.type==="forest")location.hash="forest";
  if(e.data?.type==="yard-playing"){
    yardTookOver=true;
    if(!media.paused)media.pause();
  }
  if(e.data?.type==="yard-ready")iframe.contentWindow.postMessage({type:"cue-album",audio:album[current].audio,time:position(),playing:playing&&!media.paused,gain:muted?0:volume},location.origin)
});
choose(0,false);
switchScene();
})();
