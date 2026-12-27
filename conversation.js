(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const main=document.querySelector('#shell main');
  const prompt=$('prompt'), thread=$('thread'), messages=$('messages');
  const local=window.InteonLocal;
  const scenes=window.inteonScenes;
  const listener=window.inteonListener;
  const free=$('free-chat');
  const phone=$('phone-chat'), phoneState=$('phone-state');
  const explanation=phoneState.textContent;
  let phoneTurns=[];
  phone.checked=false;
  phone.onchange=()=>{
    running?.abort();
    phoneState.textContent=explanation;
    phoneTurns=[];
    listener.reset();
    if(phone.checked) free.checked=false;
  };
  async function askPhone(text,signal){
    const controller=new AbortController();
    const stop=()=>controller.abort();
    signal.addEventListener('abort',stop,{once:true});
    const timeout=setTimeout(stop,7000);
    try{
      const response=await fetch('http://127.0.0.1:18652/story',{
        method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({text:[...phoneTurns,text].join('\n').slice(-900)})
      });
      if(!response.ok) return;
      const {answer,source}=await response.json();
      if(signal.aborted || typeof answer!=='string' || !/^(?:…|[а-яё ,—–«»-]{3,88}\?)$/iu.test(answer)) return;
      phoneState.textContent=source==='qwen4'?'OnePlus · Qwen4 на ПК':source==='qwen3'?'OnePlus · Qwen3 на телефоне':'OnePlus · закрытый режим';
      return {topic:'story',answer};
    }catch{}finally{
      clearTimeout(timeout);
      signal.removeEventListener('abort',stop);
    }
  }
  // A new visit always starts with the discreet listener.
  free.checked=false;
  free.onchange=()=>{
    phone.checked=false;
    phoneState.textContent=explanation;
    running?.abort();
    phoneTurns=[];
    listener.reset();
    scenes?.reset();
    $('expand-model').hidden=true;
  };
  const memoryKey='inteon-memory-v1', prefKey='inteon-remember', modelKey='inteon-qwen';
  let noticeTimer, confirmTimer, running, download, recognition;
  function notice(text) {
    clearTimeout(noticeTimer);
    $('notice').textContent=text;
    noticeTimer=setTimeout(()=>{$('notice').textContent=''},4400);
  }
  window.inteonNotice=notice;
  function get(key) {
    try{return localStorage.getItem(key)}catch{return null}
  }
  function put(key,value) {
    try {
      if(value===null) localStorage.removeItem(key);
      else localStorage.setItem(key,value);
    } catch {notice('Браузер заблокировал сохранение. Память доступна до закрытия страницы.')}
  }
  function readMemory() {
    try {
      const data=JSON.parse(get(memoryKey));
      if(data?.groups && typeof data.groups==='object') {
        // Old local conversations can contain the retired introduction.
        for(const row of data.groups.talk || []) {
          if(/^(?:Я Интеон\.|Меня не зовут\.)/i.test(row.answer)) row.answer='А зачем?';
          if(row.answer?.startsWith('Жми на домик. ')) row.answer='Вымышленный двор по мотивам реальных мест.';
        }
        return data;
      }
    } catch {}
    return {groups:{}};
  }
  $('remember').checked=get(prefKey)!=='off';
  let memory=$('remember').checked ? readMemory() : {groups:{}};
  const save=()=>{if($('remember').checked && get(prefKey)!=='off') put(memoryKey,JSON.stringify(memory))};
  const recent=()=>Object.values(memory.groups).flat().sort((a,b)=>b.at-a.at);
  function store(topic,q,answer,source) {
    const group=memory.groups[topic]??=[];
    group.push({q,answer,source,at:Date.now()});
    // Bound storage per topic, so an active subject cannot evict other interests.
    if(group.length>32) group.shift();
    save();
  }
  function context(topic) {
    const related=memory.groups[topic]?.slice(-1)||[];
    const rows=[...new Set([...recent().slice(0,2),...related])].sort((a,b)=>a.at-b.at);
    const history=rows.flatMap(row=>[
      {role:'user',content:row.q.slice(0,170)},
      ...(row.answer?[{role:'assistant',content:row.answer.slice(0,230)}]:[])
    ]);
    if(memory.facts?.length) history.unshift({role:'user',content:memory.facts.slice(-2).join('. ').slice(0,200)});
    if(memory.name) history.unshift({role:'user',content:'Меня зовут '+memory.name+'.'});
    return history;
  }
  const topicPattern={
    linux:/linux|линукс|ubuntu|убунту/i, code:/программир|код|python|питон|javascript/i,
    ml:/нейро|обучени|машинно|модел/i, servers:/сервер|docker|докер/i,
    blockchain:/блокчейн|биткоин|эфириум/i, security:/безопасност|защит|парол/i,
    music:/музык|трек|бит[аеу]?\s|пульт|инструментал|барабан/i, yard:/двор|улиц|урал[ь]?ск/i
  };
  const relatedQuestions=new Map([
    ['Что такое нейросеть?', 'Как обучить нейросеть?'],
    ['Как обучить нейросеть?', 'Пример цикла обучения PyTorch'],
    ['Пример цикла обучения PyTorch','Что такое переобучение'],
    ['Что такое Python?', 'Напиши hello world на python'],
    ['Как начать программировать?', 'Как запустить Python'],
    ['Что такое Linux?', 'Как пользоваться терминалом Linux'],
    ['Что такое сервер?', 'Как поднять локальный сервер на Linux'],
    ['Что такое блокчейн?', 'Что такое консенсус в блокчейне']
  ]);
  function followUp(brain,last) {
    const prev=brain.lessons.findIndex(d=>d.source && d.answer===last?.answer);
    if(prev<0) return null;
    const lesson=brain.lessons[prev];
    const linked=relatedQuestions.get(lesson.questions[0]);
    const next=brain.lessons.find(d=>d.questions[0]===linked) ||
      brain.lessons.slice(prev+1).find(d=>d.topic===lesson.topic);
    return next || null;
  }
  const junk=text=>!/[a-zа-яё]{2}/i.test(text) ||
    /^(?:лол|кек|абракадабра|тест|фигня|хаха+|бла\s*бла.*|[ахы]+|[ао]+|[aфsыdвfаgпhрjоkлlд]{4,}|(.)\1{3,})[ .!?]*$/i.test(text) ||
    /^(?:[а-яa-z]{9,})$/i.test(text)&&!/[аеёиоуыэюяaeiou]/i.test(text);
  function responseOf(lesson) {
    const options=[lesson.answer,...lesson.variants||[]];
    const prev=memory.groups.talk?.at(-1)?.answer;
    const unused=options.filter(value=>value!==prev);
    const answer=unused.length ? unused[Math.floor(Math.random()*unused.length)] : lesson.answer;
    return {topic:lesson.topic,answer,source:lesson.source};
  }
  async function reply(text, signal) {
    const normalized=text.toLowerCase().replace(/[!?.]+$/g,'').trim();
    const direct=answer=>({topic:'talk',answer});
    if(/^(?:ты (?:бот|нейросеть|настоящая нейросеть|человек|живой человек)|ты (?:бот или человек|человек или бот))$/.test(normalized))
      return direct('Нейросеть. А что?');
    if(/^(?:ты тут|ты здесь|ты живой|ау)$/.test(normalized)) return direct('Тут.');
    const music=window.inteonMusic(text);
    if(music) return {topic:'music',answer:music};
    if(/^(?:а )?(?:(?:ты )?помнишь[, ]+)?(?:как меня зовут|меня как зовут|как мо[её] имя|мо[её] имя|кто я|назови мо[её] имя)$/.test(normalized))
      return direct(memory.name?'Тебя зовут '+memory.name+'.':'А ты говорил?');
    const callMe=text.match(/^(?:(?:привет|здравствуй|кстати|а|запомни)[,!\s]+)?(?:меня зовут|зови меня|мо[её] имя)\s+([а-яёa-z][а-яёa-z-]{1,34})(?:[.!,]|$)/i);
    if(callMe) {
      memory.name=callMe[1][0].toUpperCase()+callMe[1].slice(1);
      return direct(memory.name+'? Здорово.');
    }
    if(/^(?:запомни|не забудь)[,: ]+/i.test(text) || /^я (?:люблю|занимаюсь|живу|работаю|пишу|изучаю) /i.test(text)){
      const fact=text.replace(/^(?:запомни|не забудь)[,: ]+(?:что )?/i,'').trim();
      const topic=Object.keys(topicPattern).find(t=>topicPattern[t].test(fact))||'talk';
      memory.facts=[...new Set([...(memory.facts||[]),fact])].slice(-12);
      return {topic,answer:$('remember').checked?'Запомнил.':'Держу в голове до перезагрузки.'};
    }
    if(/^(?:что (?:ты )?(?:знаешь|помнишь|запомнил) (?:обо мне|про меня)|что (?:я )?(?:просил|просила) запомнить|что ты помнишь|что я люблю|где я (?:живу|работаю))/.test(normalized)){
      const facts=[memory.name?'Тебя зовут '+memory.name+'.':'',...(memory.facts||[]).map(f=>'«'+f+'»')].filter(Boolean);
      return direct(facts.length?'Вот что помню из твоих слов.\n'+facts.join('\n'):'Пока ничего личного. Можешь сказать «Запомни» и продолжить.');
    }
    if(/^(?:напомни(?:,? (?:что|про|о ч[её]м))?$|о ч[её]м (?:мы )?(?:говорили|общались)|что (?:мы )?обсуждали|что я (?:писал|говорил|спрашивал)|верн[её]мся к|продолжим про)/.test(normalized)){
      const topic=Object.keys(topicPattern).find(t=>topicPattern[t].test(text));
      const prev=topic?memory.groups[topic]?.at(-1):recent().find(row=>row.source&&!row.answer.startsWith('Твои слова'))||recent()[0];
      if(!prev) return direct('Такого в памяти пока нет.');
      return {topic:'talk',answer:'Твои слова — «'+prev.q+'».'+(prev.answer?'\n\n'+prev.answer:''),source:prev.source};
    }
    const brain=await window.inteonBrain();
    signal.throwIfAborted();
    if(/^(?:а |давай )?(?:пример|покажи пример|покажи код|дальше|продолжай|ещ[её]|подробнее|расскажи подробнее|что дальше|продолжим|можно пример)$/.test(normalized)){
      const next=followUp(brain,recent()[0]);
      return next ? responseOf(next) : direct('');
    }
    if(/^(?:да|нет|(?:а )?почему|и что|зачем)$/.test(normalized)) return direct('');
    if(/^(?:откуда (ты )?(?:это )?знаешь|источник|дай ссылку|где почитать|пруфы)$/.test(normalized)){
      const last=recent().find(row=>row.source);
      if(last) return {topic:'talk',answer:'Вот первоисточник. Сверяй.',source:last.source};
    }
    const query=text.replace(/^(?:привет|здравствуй|слушай|слышь|ладно|брат|вася)[,! ]+(.{5,})/i,'$1')
      .replace(/нейронн(?:ую|ые|ая|ых|ой) сет(?:ь|и|ей)/gi,'нейросеть')
      .replace(/(?:вкратце|в двух словах|суть |по-простому)/gi,'');
    const prediction=brain.predict(query);
    const selected=brain.lessons[prediction.index];
    if(selected && !/^(?:в каком году|когда родил|кто (?:создал|придумал|изобр[её]л)|какая цена|сколько стоит)/.test(normalized)) return responseOf(selected);
    // Keep ungrounded technical advice and current facts out of the small creative model.
    const needsSource=prediction.topic!=='talk' || Object.entries(topicPattern).some(([topic,pattern])=>
      !['music','yard'].includes(topic) && pattern.test(text)) ||
      /(?:цен[ауы]|сегодня|завтра|новости|когда|сколько стоит|курс |парол|диагноз|лечени|инвестиц|лекарств|взлом|уязвимост)/i.test(text);
    if(needsSource) return {topic:prediction.topic};
    if(!local.ready) return {topic:prediction.topic,canExpand:true};
    const answer=await local.answer(text,context(prediction.topic),signal);
    return {topic:prediction.topic,answer,generated:true};
  }

  function show(element,text) {
    for(const [i,block] of text.split('\x60\x60\x60').entries()){
      if(i%2) {
        const pre=document.createElement('pre');
        const code=document.createElement('code');
        code.textContent=block.replace(/^[\w+-]*\n/,'').trimEnd();
        pre.append(code);
        element.append(pre);
      } else {
        for(const [j,part] of block.split('\x60').entries()){
          if(j%2){
            const code=document.createElement('code');
            code.textContent=part;
            element.append(code);
          } else element.append(part);
        }
      }
    }
  }
  function bubble(mine,text,source,generated) {
    const item=document.createElement('article');
    item.className=mine?'mine':'reply';
    if(mine) item.textContent=text;
    else {
      item.append($('signature').content.cloneNode(true));
      show(item,text);
      if(source && /^https:\/\//.test(source)){
        const link=document.createElement('a');
        link.href=source;
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.textContent='Источник · '+new URL(source).hostname.replace(/^www\./,'')+' ↗';
        item.append(link);
      } else if(generated) {
        const label=document.createElement('small');
        label.textContent='Qwen · локальная генерация';
        item.append(label);
      }
    }
    messages.append(item);
    thread.scrollTop=Math.min(thread.scrollHeight-thread.clientHeight,item.offsetTop-30);
    return item;
  }
  function resizeInput(){
    prompt.style.height='auto';
    prompt.style.height=prompt.scrollHeight+'px';
  }
  function busy(value){
    $('send').querySelector('use').setAttribute('href',value?'#stop':'#arrow');
    $('send').title=value?'Остановить':'Отправить';
    $('send').setAttribute('aria-label',$('send').title);
  }
  // Only a completed reply grants another five silent turns in this visit.
  const maxSkips=5;
  let skipsLeft=0;
  function shortReply(text,quiet){
    if(quiet) return 'Ладно.';
    if(junk(text)) return 'Слушаю.';
    return text.includes('?') ? 'Не знаю.' : 'А подробнее?';
  }
  async function submit(){
    const text=prompt.value.trim();
    if(!text) {prompt.focus();return}
    running?.abort();
    recognition?.abort();
    const job=running=new AbortController();
    notice('');
    $('expand-model').hidden=true;
    prompt.value='';
    resizeInput();
    main.classList.add('active');
    thread.hidden=false;
    bubble(true,text);
    // Reserve the turn now so a superseded request cannot extend the silence.
    const mustReply=skipsLeft===0;
    if(!mustReply) skipsLeft--;
    if(!matchMedia('(pointer:coarse)').matches) prompt.focus();
    let pending;
    const timer=setTimeout(()=>{
      pending=bubble(false,'Думаю…');
      pending.classList.add('thinking');
      busy(true);
    },350);
    function done(){clearTimeout(timer);pending?.remove();if(running===job) busy(false)}
    job.signal.addEventListener('abort',done,{once:true});
    let result, quiet=false;
    try{
      if(free.checked){
        const scene=scenes?.respond(text);
        quiet=scene?.answer==='';
        result=scene ?? (junk(text) ? null : await reply(text,job.signal));
      }else{
        const playback=window.inteonMusic?.(text);
        if(playback) result={topic:'music',answer:playback};
        else if(phone.checked){
          const backup=listener.respond(text);
          result=await askPhone(text,job.signal);
          if(job.signal.aborted) return;
          if(!result){
            phoneState.textContent='Вопрос подобрал браузер. При следующем сообщении повторим подключение.';
            result=backup;
          }
          phoneTurns=[...phoneTurns,text,result.answer].slice(-4);
        }
        // Keep short replies such as "3" available to the story listener.
        if(!result?.answer && (!junk(text) || /\d/.test(text))) result=listener.respond(text);
        if(result?.answer==='…'){
          quiet=true;
          result=null;
        }
      }
    }catch{
      if(!free.checked) result={topic:'story',answer:'А что ты сам об этом думаешь?'};
    }finally{
      done();
      if(running===job) running=null;
    }
    if(job.signal.aborted) return;
    if(!result?.answer?.trim()){
      if(!mustReply) return;
      result={topic:'talk',answer:shortReply(text,quiet)};
    }
    bubble(false,result.answer,result.source,result.generated);
    skipsLeft=maxSkips;
    store(result.topic,text,result.answer,result.source);
  }
  $('ask').onsubmit=event=>{
    event.preventDefault();
    if(running && !prompt.value.trim()) running.abort();
    else submit();
  };
  prompt.oninput=resizeInput;
  prompt.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
      e.preventDefault();
      if(prompt.value.trim()) submit();
    }
  };

  // One continuous conversation. A fresh visit starts with an empty viewport.
  $('expand-model').onclick=$('options').onclick=()=>$('prefs').showModal();
  function forget(){
    running?.abort();
    skipsLeft=0;
    scenes?.reset();
    phoneTurns=[];
    listener.reset();
    memory={groups:{}};
    put(memoryKey,null);
    $('expand-model').hidden=true;
    messages.replaceChildren();
    thread.hidden=true;
    main.classList.remove('active');
    $('clear').textContent='Очистить память';
  }
  $('clear').onclick=()=>{
    if(confirmTimer){
      clearTimeout(confirmTimer);confirmTimer=null;
      forget();$('prefs').close();notice('Память очищена.');
    } else {
      $('clear').textContent='Точно стереть?';
      confirmTimer=setTimeout(()=>{confirmTimer=null;$('clear').textContent='Очистить память'},4500);
    }
  };
  $('remember').onchange=()=>{
    scenes?.reset();
    phoneTurns=[];
    listener.reset();
    put(prefKey,$('remember').checked?'on':'off');
    memory=$('remember').checked ? readMemory() : {groups:{}};
  };
  window.addEventListener('storage',e=>{
    if(e.key===prefKey) $('remember').checked=e.newValue!=='off';
    if(e.key===memoryKey || e.key===prefKey || e.key===null) memory=$('remember').checked?readMemory():{groups:{}};
  });
  document.querySelectorAll('.pop').forEach(dialog=>{
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      const r=dialog.getBoundingClientRect();
      if(e.target===dialog && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
    });
  });
  const button=$('install'), status=$('load-status');
  async function install(){
    if(download){download.abort();return}
    if(local.ready){
      running?.abort();
      button.disabled=true;
      try{
        await local.remove();put(modelKey,null);
        status.textContent='Модель удалена с устройства.';
        button.textContent='Скачать модель · 533 МБ';
      }catch{status.textContent='Не удалось очистить кеш модели.'}
      finally{button.disabled=false}
      return;
    }
    download=new AbortController();
    button.textContent='Отменить';
    status.textContent='Подготовка модели…';
    try{
      await local.load(download.signal,({loaded,total})=>{
        status.textContent=loaded>=total?'Запускаю модель…':'Загрузка · '+Math.floor(loaded*100/total)+'%';
      });
      put(modelKey,'on');
      $('expand-model').hidden=true;
      status.textContent='Готово. Модель работает на этом устройстве.';
      button.textContent='Удалить модель';
    }catch{
      status.textContent=download.signal.aborted?'Загрузка остановлена.':'Не удалось запустить Qwen. Проверь соединение и свободную память.';
      button.textContent='Скачать модель · 533 МБ';
      put(modelKey,null);
    }finally{download=null}
  }
  button.onclick=install;
  if(get(modelKey)==='on') free.addEventListener('change',()=>{
    if(free.checked && !download && !local.ready && get(modelKey)==='on') install();
  },{once:true});
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  $('speak').hidden=!Speech;
  $('speak').onclick=()=>{
    if(recognition){recognition.stop();return}
    const startText=prompt.value;
    const rec=recognition=new Speech();
    rec.lang='ru-RU';
    rec.interimResults=true;
    rec.onresult=e=>{
      prompt.value=[startText,...Array.from(e.results,r=>r[0].transcript)].join(' ').trim().slice(0,3000);
      resizeInput();
    };
    rec.onend=()=>{recognition=null;$('speak').classList.remove('active')};
    rec.onerror=e=>{if(e.error!=='aborted')notice('Голосовой ввод недоступен. Проверь микрофон и разрешения.')};
    try{rec.start();$('speak').classList.add('active')}
    catch{rec.onend();notice('Не удалось включить микрофон.')}
  };
  const street=$('street');
  $('outside').onclick=()=>{
    recognition?.stop();
    const frame=document.createElement('iframe');
    frame.title='Ночной двор';
    frame.src='yard/index.html?street=1';
    $('leave').hidden=false;
    frame.onload=()=>{
      if(frame.contentDocument?.getElementById('home')) $('leave').hidden=true;
      frame.focus();
    };
    street.append(frame);
    street.showModal();
  };
  $('leave').onclick=()=>street.close();
  street.onclose=()=>street.querySelector('iframe')?.remove();
  window.addEventListener('message',e=>{
    if(e.origin===location.origin && e.data==='inteonmteca:home' && e.source===street.querySelector('iframe')?.contentWindow) street.close();
  });
  window.inteonBrain().catch(()=>{});
})();
