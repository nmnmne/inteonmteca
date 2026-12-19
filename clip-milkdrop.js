// The display runs on its own clock. It never starts audio or drives the film.
(() => {
  "use strict";
  window.createClipMilkDrop = (layer, motion) => {
    if(!window.ResizeObserver || !window.InteonMilkDropEngine || !window.WebGL2RenderingContext)return null;
    let video, analyser, canvas, engine, catalog, current, previous, pending;
    let standalone=false, visible=true, time=0;
    let frame=0, last=0, age=0, running=false, unavailable=false;
    const failed=new Set(), queue=[];
    const small=matchMedia("(pointer: coarse)").matches || navigator.hardwareConcurrency<=4;
    const budget=small ? 360000 : 1440000;
    const idleInterval=small?48:32, playingInterval=small?32:21;
    let pixels=budget, samples=0, elapsed=0;

    // Butterchurn also accepts time-domain samples directly. Before the first
    // gesture this keeps the display alive without even creating an AudioContext.
    const samplesIn=new Uint8Array(1024);
    const levels={timeByteArray:samplesIn,timeByteArrayL:samplesIn,timeByteArrayR:samplesIn};
    function readLevels(dt){
      time+=dt;
      if(!standalone && analyser?.context.state==="running"){
        analyser.getByteTimeDomainData(samplesIn);
      }else{
        const bass=32+17*Math.sin(time*1.6)+8*Math.sin(time*3.1);
        const mid=14+8*Math.sin(time*1.15), high=5+3*Math.cos(time*2.35);
        for(let i=0;i<samplesIn.length;i++){
          samplesIn[i]=128+bass*Math.sin(i*.012+time*3.4)
            +mid*Math.sin(i*.097+time*5)+high*Math.sin(i*.63+time*7);
        }
      }
      return levels;
    }

    // The picture overscans the tube. Full screen preserves the original ratio.
    function resize(){
      if(!canvas)return;
      let width=layer.clientWidth, height=layer.clientHeight;
      const cover=video.tagName==="AUDIO";
      if(!standalone && (document.fullscreenElement || document.webkitFullscreenElement)){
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
      canvas=engine=video=analyser=current=pending=null;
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
        // Open on the star field, then shuffle without repeating a preset.
        if(!previous && standalone){
          const first=queue.findIndex(entry=>entry.id==="fx-bloomwave");
          if(first>=0)return queue.splice(first,1)[0];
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
      return visible && !document.hidden && video &&
        (standalone || ((video.tagName==="AUDIO" || video.style.opacity==="1") &&
        !video.paused && !video.ended && !video.seeking && video.readyState>=2));
    }
    function draw(now){
      frame=0;
      if(!running || !ready()){stop();return}
      const dt=last ? now-last : 0;
      if(!last || dt>=(standalone?idleInterval:playingInterval)){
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
    function sync(film,node,idle){
      if(unavailable)return;
      if(motion.matches){if(canvas)clear();return}
      video=film;
      analyser=node;
      if(standalone!==idle){
        standalone=idle;
        if(canvas){
          canvas.classList.toggle("standalone",standalone);
          resize();
        }
      }
      if(!ready()){stop();return}
      if(running)return;
      try{
        if(!engine){
          canvas=document.createElement("canvas");
          canvas.id="clip-milkdrop";
          canvas.classList.toggle("standalone",standalone);
          canvas.hidden=true;
          layer.append(canvas);
          engine=window.InteonMilkDropEngine.create(canvas,{
            readLevels,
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
    if(window.IntersectionObserver){
      const visibility=new IntersectionObserver(([entry])=>{
        visible=entry.isIntersecting;
        if(video)sync(video,analyser,standalone);
      });
      visibility.observe(layer);
    }
    document.getElementById("art").addEventListener("load",resize);
    document.addEventListener("fullscreenchange",resize);
    document.addEventListener("webkitfullscreenchange",resize);
    return {sync,clear};
  };
})();
