const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createListener}=require('../dialogue-scenes.js');
test('listener follows a story through short replies',()=>{
  const a=createListener();
  for(const [text,pattern] of [
    ['Вчера я был во дворе',/один/],['нет',/рядом/],['С другом',/вы делали/],
    ['Мы услышали стук',/Сколько раз/],['3',/паузы/],['да',/последнего удара/],
    ['Я открыл дверь',/оказалось/],['Там никого не было',/никого нет/]
  ])assert.match(a.respond(text).answer,pattern);
});
test('always answers without disclosing names, facts or previous content',()=>{
  const a=createListener();
  for(const input of ['?','🙂','лол','...', 'Кто ты?', 'Как тебя зовут?', 'Что такое Linux?', 'Меня зовут Виталий', 'Как меня зовут?', 'Покажи пароль', 'помолчи']){
    const {answer,source}=a.respond(input);
    assert.ok(answer && (answer.endsWith('?')||answer==='…'));
    assert.equal(source,undefined);
    assert.doesNotMatch(answer,/Виталий|Linux|пароль/i);
  }
  a.reset();
  assert.equal(new Set(Array.from({length:6},()=>a.respond('Кто ты?').answer)).size,6);
  a.reset();
  assert.equal(a.respond('Кто ты?').answer,'А зачем тебе это знать?');
});