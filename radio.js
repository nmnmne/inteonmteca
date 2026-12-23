(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const album = window.INTEON_ALBUM;
  const audio = $('audio');
  const clock = s => Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  let index=0, loading, mixing=false, wave=[], frame;
  const peaks=$('peaks'), ctx=peaks.getContext('2d');
  const phone=matchMedia('(max-width:740px)');
  const resolveTrack = name => album.findIndex(t=>t.title.toLowerCase()===name.toLowerCase());

  window.loadAlbumAnalysis=()=>{
    if(!loading) loading = new Promise(resolve=>{
      const script=document.createElement('script');
      script.src='album-analysis.js';
      script.onload=()=>resolve();
      script.onerror=()=>{ loading=null; resolve(); };
      document.head.append(script);
    });
    return loading;
  };
  function measure(){
    const w=peaks.clientWidth, h=peaks.clientHeight;
    const density=Math.min(2,window.devicePixelRatio || 1);
    peaks.width=w*density;
    peaks.height=h*density;
    ctx.setTransform(density,0,0,density,0,0);
    wave=[];
    if(!phone.matches){
      const samples=window.DJ_ANALYSIS?.[album[index].audio]?.peaks;
      if(samples) for(let x=0;x<w;x+=4){
        let max=0;
        for(let i=Math.floor(x/w*samples.length);i<Math.min(samples.length,(x+4)/w*samples.length);i++) max=Math.max(max,samples[i]);
        wave.push(Math.max(3,Math.round(30*max)));
      }
    }
    paint();
  }
  function paint(){
    const w=peaks.clientWidth,h=peaks.clientHeight,x=w*Number($('seek').value)/$('seek').max;
    ctx.clearRect(0,0,w,h);
    if(wave.length){
      wave.forEach((v,i)=>{
        ctx.fillStyle=i*4<x?'#ff633b':'#676669';
        ctx.beginPath();
        ctx.roundRect(i*4,(h-v)/2,2.1,v,1.05);
        ctx.fill();
      });
    }else{
      ctx.fillStyle='#414143';ctx.fillRect(0,h/2-1,w,3);
      ctx.fillStyle='#ff623a';ctx.fillRect(0,h/2-1,x,3);
    }
    ctx.fillStyle='#ff693f';
    ctx.fillRect(x,h/2-(phone.matches?3:16),2,phone.matches?6:32);
  }
  function renderTime(){
    const s=audio.currentTime || 0;
    $('elapsed').textContent=clock(s);
    $('seek').value=s;
    $('seek').setAttribute('aria-valuetext',clock(s)+' из '+$('total').textContent);
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(paint);
  }
  function button(id,glyph,label){
    $(id).querySelector('use').setAttribute('href','#'+glyph);
    $(id).setAttribute('aria-label',label);
    $(id).title=label;
  }
  function reflect(){
    button('toggle',audio.paused?'play':'pause',audio.paused?'Воспроизвести':'Пауза');
    if(navigator.mediaSession && !mixing) navigator.mediaSession.playbackState=audio.paused?'paused':'playing';
  }
  function play(){
    audio.play().catch(e=>{ if(e.name!=='AbortError') window.inteonNotice('Трек не загрузился. Попробуй следующий.'); });
  }
  function select(num,playing,time=0){
    index=(num+album.length)%album.length;
    const t=album[index];
    if(audio.getAttribute('src')!==t.audio) {
      audio.src=t.audio;
      if(navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata=new MediaMetadata({
        title:t.title, artist:t.artist||'inteonmteca', artwork:t.poster?[{src:t.poster}]:[]
      });
    }
    if(time || audio.currentTime) audio.currentTime=time;
    $('track').textContent=t.title;
    $('artist').textContent=t.artist||'inteonmteca';
    $('art').hidden=!t.poster;
    if(t.poster) $('art').src=t.poster;
    $('seek').max=t.duration;
    $('total').textContent=clock(t.duration);
    measure();renderTime();
    if(playing) play(); else audio.pause();
    reflect();
  }
  function refreshVolume(){
    const v=audio.muted ? 0 : audio.volume;
    $('volume').value=v;
    $('volume').style.setProperty('--vol',v*100+'%');
    button('mute',v?'sound':'muted',v?'Выключить звук':'Включить звук');
  }
  function list(){
    const filter=$('filter').value.toLowerCase().trim();
    const songs=$('songs');
    songs.replaceChildren();
    album.forEach((t,i)=>{
      if(!(t.title+' '+t.artist).toLowerCase().includes(filter)) return;
      const row=document.createElement('button');
      row.setAttribute('aria-current',String(i===index));
      const n=document.createElement('span'), duration=document.createElement('span');
      n.textContent=String(i+1).padStart(2,'0');
      duration.textContent=clock(t.duration);
      row.append(n,[t.artist,t.title].filter(Boolean).join(' — '),duration);
      row.onclick=()=>{select(i,true);$('tracks').close()};
      songs.append(row);
    });
    if(!songs.childElementCount) songs.textContent='Такого трека здесь нет';
  }
  $('filter').oninput=list;
  $('list').onclick=$('now').onclick=()=>{
    $('filter').value='';
    list();
    $('tracks').showModal();
    $('songs').querySelector('[aria-current=true]').scrollIntoView({block:'center'});
  };
  $('art').onerror=()=>{ $('art').hidden=true };
  $('toggle').onclick=()=>audio.paused?play():audio.pause();
  $('prev').onclick=()=>select(index-1,true);
  $('skip').onclick=audio.onended=()=>select(index+1,true);
  audio.onpause=audio.onplay=reflect;
  audio.ontimeupdate=renderTime;
  audio.onvolumechange=refreshVolume;
  $('seek').oninput=()=>{audio.currentTime=Number($('seek').value);renderTime()};
  $('volume').oninput=()=>{audio.muted=false;audio.volume=Number($('volume').value)};
  $('mute').onclick=()=>{audio.muted=!audio.muted && audio.volume>0;if(!audio.volume) audio.volume=.75};
  $('mixer').onclick=()=>{
    if(mixing) return;
    mixing=true;
    window.openBooth({tracks:album,audio,index,onClose:state=>{
      mixing=false;
      select(state.index,state.playing,state.time);
      $('mixer').focus();
    }});
  };
  if(navigator.mediaSession) for(const [name,fn] of Object.entries({
    play,pause:()=>audio.pause(),nexttrack:$('skip').onclick,previoustrack:$('prev').onclick,
    seekto:e=>{audio.currentTime=e.seekTime}
  })) {
    try{navigator.mediaSession.setActionHandler(name,e=>{if(!mixing) fn(e)})}catch{}
  }
  select(index,false);
  audio.volume=.75;
  refreshVolume();
  new ResizeObserver(measure).observe(peaks);
  phone.addEventListener('change',()=> {if(!phone.matches) window.loadAlbumAnalysis().then(measure)});
  if(!phone.matches) window.loadAlbumAnalysis().then(measure);
  window.inteonMusic=message=>{
    const cmd=message.toLowerCase().replace(/[.!?]+$/,'').trim();
    if(/^(что (за трек|сейчас играет|играет)|какой (сейчас )?трек)$/.test(cmd)) return 'Сейчас на плеере — '+[album[index].artist,album[index].title].filter(Boolean).join(' — ')+'.';
    if(/^(пауза|останови музыку|поставь на паузу|выключи музыку)$/.test(cmd)){
      audio.pause();return 'Тишина. Тоже трек.';
    }
    if(/^(дальше трек|следующий трек|переключи трек)$/.test(cmd)) select(index+1,true);
    else if(/^(включи (музыку|трек)|играй|продолжи музыку)$/.test(cmd)) play();
    else {
      const match=cmd.match(/^(?:включи|поставь) (?:трек )?(.+)$/);
      if(!match || resolveTrack(match[1])<0) return '';
      select(resolveTrack(match[1]),true);
    }
    return 'На очереди — '+album[index].title+'.';
  };
})();
