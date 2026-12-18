/* This file is loaded in the courtyard, before the studio is created. */
(() => {
  const parentOrigin=location.origin;
  const embedded=window.parent !== window;
  const send=(type,info={})=>{
    if(embedded) window.parent.postMessage({type,...info},parentOrigin);
    else if(type==='forest') location.href='./#forest';
  };
  if (Array.isArray(window.INTEONMTECA_PLAYLIST)) {
    const ids=new Set(window.INTEONMTECA_PLAYLIST.map(t=>t.id));
    for (const t of window.INTEON_ALBUM || []) {
      if (!ids.has(t.audio)) window.INTEONMTECA_PLAYLIST.push({id:t.audio,title:t.title,artist:t.artist||'inteonmteca',audio:t.audio,duration:t.duration});
    }
  }
  window.addEventListener('DOMContentLoaded',()=>{
    const button=document.createElement('button');
    button.id='fern';button.type='button';
    button.title='After the rain';button.setAttribute('aria-label','Rainforest');
    button.innerHTML='<svg viewBox="0 0 32 32" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" fill-opacity=".12" d="M7 25C-1 6 19 11 26 3c1 16-3 25-19 22Z"/><path d="M4 29c4-8 12-9 17-18m-8 10-1-5m5 1h5"/></svg>';
    button.onclick=()=>send('forest');
    document.body.append(button);
    if(!embedded)return;
    const engine=window.DJEngine,library=window.DJStudioLibrary;
    if(!engine||!library)return;
    let last=false;
    const signal=()=>{
      const s=engine.snapshot({meters:false}),active=s.B.playing?'B':s.A.playing?'A':'';
      if(!active){last=false;return}
      if(last===active)return;
      last=active;send('yard-playing');
    };
    addEventListener('dj-change',signal);
    addEventListener('message',async e=>{
      if(e.origin!==parentOrigin || e.source!==window.parent || e.data?.type!=='cue-album')return;
      const t=window.INTEON_ALBUM?.find(t=>t.audio===e.data.audio);
      const s=engine.snapshot({meters:false});
      if(!t||s.A.playing||s.B.playing)return;
      if(await library.load('A',t.audio)){
        engine.seek('A',Math.min(Number(e.data.time)||0,t.duration));
        engine.setMaster(Math.max(0,Math.min(1,Number(e.data.gain)||0)));
        if(e.data.playing&&!engine.snapshot({meters:false}).A.playing)engine.toggle('A');
      }
    });
    send('yard-ready');
  });
})();
