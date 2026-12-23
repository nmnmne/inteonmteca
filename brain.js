(() => {
  "use strict";
  // Same binary token features and L2 normalization as tools/knowledge/train.py.
  function create(model) {
    const {lessons, width, idf} = model;
    const stop = new Set(model.stop);
    const vocab = new Map(model.vocab.map((name,i)=>[name,i]));
    const unpack = ({scale,data})=>Float32Array.from(atob(data),c=>{
      const byte=c.charCodeAt(0);
      return (byte>127 ? byte-256 : byte)*scale;
    });
    const hidden=unpack(model.layer), output=unpack(model.head);
    function encode(text) {
      const words=text.toLowerCase().replace(/ё/g,'е').match(/[а-яa-z0-9]+/g)||[];
      const terms=words.filter(w=>!stop.has(w));
      const features=new Set();
      for(const token of terms.length ? terms : words) {
        features.add('='+token);
        const w='^'+token+'$';
        for(const n of [3,4]) for(let i=0;i+n<=w.length;i++) features.add(w.slice(i,i+n));
      }
      const keys=[];
      let sum=0;
      for(const f of features) {
        const k=vocab.get(f);
        // Keep unseen features in the denominator when checking open-set coverage.
        if(k===undefined) {sum+=f[0]==='='?160:50;continue}
        keys.push(k);
        sum+=idf[k]*idf[k];
      }
      return {keys,norm:Math.sqrt(sum)||1};
    }
    function infer({keys,norm}) {
      const layer=new Float32Array(width);
      for(const k of keys) {
        const v=idf[k]/norm;
        for(let i=0;i<width;i++) layer[i]+=hidden[k*width+i]*v;
      }
      const scores=new Float32Array(lessons.length);
      for(let i=0;i<width;i++) if(layer[i]>0) {
        for(let j=0;j<scores.length;j++) scores[j]+=output[i*scores.length+j]*layer[i];
      }
      return scores;
    }
    const examples=lessons.flatMap((lesson,i)=>lesson.questions.map(q=>({...encode(q),i})));
    const topics=[...new Set(lessons.map(l=>l.topic))];
    function predict(text) {
      const x=encode(text);
      if(!x.keys.length) return {index:-1,topic:'talk'};
      const scores=infer(x);
      const features=new Set(x.keys);
      const match=new Float32Array(scores.length);
      for(const q of examples) {
        let dot=0;
        for(const k of q.keys) if(features.has(k)) dot+=idf[k]**2;
        match[q.i]=Math.max(match[q.i],dot/(q.norm*x.norm));
      }
      // A sharp softmax alone is a poor reason to answer an unfamiliar question.
      const ranking=Array.from(scores,(score,i)=>({i,score:score+match[i]*15})).sort((a,b)=>b.score-a.score);
      const [{i,score},second]=ranking;
      const similarity=match[i], margin=score-second.score;
      const lesson=lessons[i];
      const confident=lesson.topic==='talk' ? similarity>.68 && margin>3 :
        (similarity>.49 && margin>2.6 && scores[i]>5) ||
        (similarity>.34 && margin>4 && scores[i]>7.5) ||
        (similarity>.27 && margin>3 && scores[i]>10) ||
        (similarity>.19 && margin>5 && scores[i]>12) ||
        (similarity>.19 && margin>7 && scores[i]>9);
      const accepted=similarity>.985 || confident;
      return {index:accepted?i:-1, topic:accepted||similarity>.3?lesson.topic:'talk',similarity,margin,score:scores[i]};
    }
    return {predict,lessons,topics};
  }

  if(typeof module!=='undefined' && module.exports) {module.exports=create;return}
  let pending;
  window.inteonBrain=()=>pending??=(async()=>{
    const r=await fetch('assets/inteon/retriever-v1.json');
    if(!r.ok) throw Error('Missing knowledge weights');
    return create(await r.json());
  })().catch(e=>{pending=null;throw e});
})();
