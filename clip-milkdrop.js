// The film and the FLAC transport own playback. This layer only follows them.
(() => {
  "use strict";
  window.createClipMilkDrop = (layer, motion) => {
    if(!window.ResizeObserver || !window.InteonMilkDropEngine || !window.WebGL2RenderingContext)return null;
    let video, source, canvas, engine, catalog, current, previous, pending;
    let frame=0, last=0, age=0, running=false, unavailable=false;
    const failed=new Set(), queue=[];
    const small=matchMedia("(pointer: coarse)").matches || navigator.hardwareConcurrency<=4;
    const budget=small ? 360000 : 1440000;
    let pixels=budget, samples=0, elapsed=0;

    // The cover fills the player. Keep black bars clear when the source is contained.
    function resize(){
      if(!canvas)return;
      let width=layer.clientWidth, height=layer.clientHeight;
      const cover=video.tagName==="AUDIO";
      if(!cover || document.fullscreenElement || document.webkitFullscreenElement){
        const art=cover && document.getElementById("art");
        const w=cover ? art.naturalWidth : video.videoWidth;
        const h=cover ? art.naturalHeight : video.videoHeight;
        if(w && h){
          const ratio=Math.min(width/w,height/h);
          width=w*ratio;
          height=h*ratio;
        }
      }
      if(width<1 || height<1)return;
      canvas.style.width=width+"px";
      canvas.style.height=height+"px";
      const scale=Math.min(devicePixelRatio||1,2,Math.sqrt(pixels/(width*height)));
      engine.resize(Math.max(2,Math.round(width*scale)),Math.max(2,Math.round(height*scale)));
    }
    const observer=new ResizeObserver(resize);
    function stop(){
      cancelAnimationFrame(frame);
      running=false;
      frame=last=samples=elapsed=0;
    }
    function clear(){
      stop();
      observer.disconnect();
      canvas?.remove();
      engine?.dispose();
      canvas=engine=video=source=current=pending=null;
      age=0;
    }
    function handleError(error,entry){
      if(entry && error?.kind==="preset"){
        failed.add(entry.id);
        current=null;
        if(catalog.some(p=>!failed.has(p.id))){
          if(running)next();
          return;
        }
      }
      // Shader or device failures must never interrupt the video or its sound.
      unavailable=true;
      clear();
    }
    function pick(){
      while(queue.length && failed.has(queue.at(-1).id))queue.pop();
      if(!queue.length){
        queue.push(...catalog.filter(p=>!failed.has(p.id)));
        for(let i=queue.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1));
          [queue[i],queue[j]]=[queue[j],queue[i]];
        }
        if(queue.length>1 && queue.at(-1)===previous)queue.unshift(queue.pop());
      }
      return queue.pop();
    }
    async function next(){
      const owner=engine;
      pending=owner;
      let entry;
      try{
        // Factories contain precompiled equations, so the player keeps its strict CSP.
        catalog??=(await import("./assets/milkdrop/clip-presets.js?v=3")).clips;
        if(engine!==owner)return;
        entry=pick();
        if(!await owner.setPreset(entry,current?2.5:0) || engine!==owner)return;
        current=previous=entry;
        age=0;
        pending=null;
        if(running && !frame)frame=requestAnimationFrame(draw);
      }catch(error){
        if(engine!==owner)return;
        pending=null;
        handleError(error,entry);
      }
    }
    function ready(){
      return !document.hidden && !motion.matches && video &&
        (video.tagName==="AUDIO" || video.style.opacity==="1") &&
        !video.paused && !video.ended && !video.seeking && video.readyState>=2 &&
        source?.context.state==="running";
    }
    function draw(now){
      frame=0;
      if(!running || !ready()){stop();return}
      const dt=last ? now-last : 0;
      if(!last || dt>=(small?32:21)){
        last=now;
        try{
          if(engine.render(dt/1000)){
            canvas.hidden=false;
            if(canvas.dataset.preset!==current.id)canvas.dataset.preset=current.id;
            age+=Math.min(250,dt);
            if(age>=20000 && !pending)next();
          }
          // Back off only after sustained slow frames, ignoring seeks and first loads.
          if(dt>0 && dt<200 && age>2500){
            elapsed+=dt;
            if(++samples===45){
              if(elapsed/samples>52 && pixels>150000){
                pixels=Math.max(150000,Math.floor(pixels*.65));
                resize();
              }
              samples=elapsed=0;
            }
          }
        }catch(error){handleError(error,current);return}
      }
      frame=requestAnimationFrame(draw);
    }
    function sync(film,node,play){
      if(unavailable)return;
      if(motion.matches){if(canvas)clear();return}
      video=film;
      source=node;
      if(!play || !ready()){stop();return}
      if(running)return;
      try{
        if(!engine){
          canvas=document.createElement("canvas");
          canvas.id="clip-milkdrop";
          canvas.hidden=true;
          layer.append(canvas);
          engine=window.InteonMilkDropEngine.create(canvas,{
            sourceNode:()=>source,
            loadData:entry=>entry.make()
          });
          resize();
          observer.observe(layer);
        }
        running=true;
        if(current)frame=requestAnimationFrame(draw);
        else if(!pending)next();
      }catch(error){handleError(error)}
    }
    document.getElementById("art").addEventListener("load",resize);
    document.addEventListener("fullscreenchange",resize);
    return {sync,clear};
  };
})();
