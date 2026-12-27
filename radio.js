(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const album = window.INTEON_ALBUM;
  const audio = $('audio');
  const clock = s => Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  let index=0, loading, mixing=false, wave=[], frame;
  const peaks=$('peaks'), ctx=peaks.getContext('2d');
  const credit = track => [track.artist,track.title].filter(Boolean).join(' — ');
  const trackKey = text => text.toLowerCase().replace(/[\s—–-]+/g,' ').trim();
  function resolveTrack(name){
    const key=trackKey(name);
    return album.findIndex(t=>trackKey(t.title)===key || trackKey(credit(t))===key);
  }
  const drawer=$('tracks'), now=$('now'), bar=now.closest('.radio');
  const shell=$('shell'), thread=$('thread');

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
    if(w && h){
      const samples=window.DJ_ANALYSIS?.[album[index].audio]?.peaks;
      if(samples) for(let x=0;x<w;x+=4){
        let max=0;
        for(let i=Math.floor(x/w*samples.length);i<Math.min(samples.length,(x+4)/w*samples.length);i++) max=Math.max(max,samples[i]);
        wave.push(Math.max(3,Math.round((h-6)*max)));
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
    ctx.fillRect(x,2,2,h-4);
  }
  function renderTime(){
    const s=audio.currentTime || 0;
    $('elapsed').textContent=clock(s);
    $('seek').value=s;
    bar.style.setProperty('--progress',100*Number($('seek').value)/$('seek').max+'%');
    $('seek').setAttribute('aria-valuetext',clock(s)+' из '+$('total').textContent);
    cancelAnimationFrame(frame);
    if(drawer.open) frame=requestAnimationFrame(paint);
  }
  function button(id,glyph,label){
    $(id).querySelector('use').setAttribute('href','#'+glyph);
    $(id).setAttribute('aria-label',label);
    $(id).title=label;
  }
  function reflect(){
    for (const id of ['toggle','drawer-toggle']) {
      button(id,audio.paused?'play':'pause',audio.paused?'Воспроизвести':'Пауза');
    }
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
    for(const prefix of ['', 'drawer-']){
      $(prefix+'track').textContent=t.title;
      $(prefix+'artist').textContent=t.artist||'inteonmteca';
      const art=$(prefix+'art');
      art.hidden=!t.poster;
      if(t.poster) art.src=t.poster;
    }
    now.title='Открыть плеер · '+t.title;
    now.setAttribute('aria-label',now.title);
    if(drawer.open) markCurrent();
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
  function markCurrent(){
    const songs=$('songs');
    songs.querySelector('[aria-current=true]')?.setAttribute('aria-current','false');
    const row=songs.querySelector('[data-index="'+index+'"]');
    if(!row) return;
    row.setAttribute('aria-current','true');
    row.scrollIntoView({block:'nearest'});
  }
  function list(){
    const filter=$('filter').value.toLowerCase().trim();
    const songs=$('songs');
    songs.replaceChildren();
    album.forEach((t,i)=>{
      if(!(t.title+' '+t.artist).toLowerCase().includes(filter)) return;
      const row=document.createElement('button');
      row.dataset.index=i;
      row.setAttribute('aria-current',String(i===index));
      const n=document.createElement('span'), title=document.createElement('b'), duration=document.createElement('span');
      n.textContent=String(i+1).padStart(2,'0');
      duration.textContent=clock(t.duration);
      title.textContent=credit(t);
      row.append(n,title,duration);
      row.onclick=()=>select(i,true);
      songs.append(row);
    });
    if(!songs.childElementCount) songs.textContent='Такого трека здесь нет';
  }
  $('filter').oninput=list;

  // Keep readers at their place. Only follow the bottom when it was visible
  // before the player, keyboard or multiline composer shortened the thread.
  const atEnd=()=>thread.scrollHeight-thread.scrollTop-thread.clientHeight<3;
  let follow=true, previousHeight=0;
  thread.addEventListener('scroll',()=>{
    if(thread.clientHeight===previousHeight) follow=atEnd();
  }, {passive:true});
  new ResizeObserver(()=>{
    const height=thread.clientHeight;
    if(drawer.open && previousHeight && height && follow) thread.scrollTop=thread.scrollHeight;
    previousHeight=height;
    follow=atEnd();
  }).observe(thread);

  // On browsers where the on-screen keyboard only resizes the visual
  // viewport, both panels must use that smaller rectangle. Leave zoom alone.
  const viewport=window.visualViewport;
  function fitPlayer(){
    const inset=drawer.open && viewport && viewport.scale===1 &&
      viewport.height<document.documentElement.clientHeight-2;
    document.body.style.setProperty('--player-height',inset?viewport.height+'px':'');
    document.body.style.setProperty('--player-top',inset?viewport.offsetTop+'px':'');
    drawer.classList.toggle('short-screen',drawer.open && (inset?viewport.height:innerHeight)<280);
  }
  now.onclick=()=>{
    follow=atEnd();
    $('filter').value='';
    list();
    drawer.show();
    fitPlayer();
    viewport?.addEventListener('resize',fitPlayer);
    viewport?.addEventListener('scroll',fitPlayer);
    now.setAttribute('aria-expanded','true');
    markCurrent();
    measure();
    if(!window.DJ_ANALYSIS) window.loadAlbumAnalysis().then(measure);
  };
  drawer.onclose=()=>{
    viewport?.removeEventListener('resize',fitPlayer);
    viewport?.removeEventListener('scroll',fitPlayer);
    fitPlayer();
    now.setAttribute('aria-expanded','false');
    if(document.activeElement===document.body) now.focus({preventScroll:true});
  };
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape' || event.defaultPrevented || event.isComposing ||
       !drawer.open || mixing || document.querySelector('dialog:modal')) return;
    event.preventDefault();
    drawer.close();
  });
  shell.addEventListener('click',event=>{
    if(drawer.open && event.target===shell) drawer.close();
  });
  $('art').onerror=$('drawer-art').onerror=e=>{ e.target.hidden=true };
  $('toggle').onclick=$('drawer-toggle').onclick=()=>audio.paused?play():audio.pause();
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
  window.inteonMusic=message=>{
    const cmd=message.toLowerCase().replace(/[.!?]+$/,'').trim().replace(/\s+/g,' ');
    if(/^(?:что (?:за (?:трек|песня)|(?:сейчас )?играет)|какой (?:сейчас )?трек|как (?:у тебя )?называется (?:этот |эта )?(?:трек|песня)|(?:назови )?(?:имя|название) (?:трека|песни))$/.test(cmd)) return credit(album[index])+'.';
    if(/^(пауза|останови музыку|поставь на паузу|выключи музыку)$/.test(cmd)){
      audio.pause();return 'Тишина. Тоже трек.';
    }
    if(/^(дальше трек|следующий трек|переключи трек)$/.test(cmd)) select(index+1,true);
    else if(/^(включи (музыку|трек)|играй|продолжи музыку)$/.test(cmd)) play();
    else {
      const match=cmd.match(/^(?:включи|поставь) (?:трек )?(.+)$/);
      const target=match ? resolveTrack(match[1]) : -1;
      if(target<0) return '';
      select(target,true);
    }
    return 'На очереди — '+album[index].title+'.';
  };
})();
