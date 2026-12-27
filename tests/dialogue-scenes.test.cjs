const test = require('node:test');
const assert = require('node:assert/strict');
const {scenes,create} = require('../dialogue-scenes.js');

test('each opening and both branches respond in context, with punctuation and case folded', () => {
  const agent=create();
  assert.equal(scenes.length,14);
  assert.equal(new Set(scenes.map(s=>s.id)).size,scenes.length);
  for(const scene of scenes){
    assert.ok(scene.cues.length>=6);
    assert.equal(scene.branches.length,2);
    for(const cue of scene.cues){
      agent.reset();
      assert.equal(agent.respond(cue.toUpperCase()+'!')?.answer,scene.line,cue);
    }
    for(const branch of scene.branches){
      assert.ok(branch.cues.length>=4);
      for(const cue of branch.cues){
        agent.reset();
        agent.respond(scene.cues[0]);
        assert.equal(agent.respond(cue+'...')?.answer,branch.line,scene.id+' / '+cue);
      }
    }
    assert.equal(agent.respond(scene.nearMiss),null,scene.nearMiss);
  }
});

test('third lines belong only to their own branch and expire immediately', () => {
  const agent=create();
  for(const scene of scenes) for(const branch of scene.branches) {
    for(const last of branch.branches || []) for(const cue of last.cues) {
      agent.reset();
      assert.equal(agent.respond(cue),null,cue);
      agent.respond(scene.cues[0]);
      agent.respond(branch.cues[0]);
      assert.deepEqual(agent.respond(cue+'?'),{answer:last.line,topic:scene.topic});
      assert.equal(agent.respond(cue),null,cue);
      agent.respond(scene.cues[0]);
      agent.respond(branch.cues[0]);
      agent.respond('Что такое Linux?');
      assert.equal(agent.respond(cue),null,cue);
    }
  }
  assert.equal(agent.respond('Дождь пошёл.').answer,'Под козырёк?');
  assert.equal(agent.respond('Давай').answer,'Там тоже капает.');
  assert.equal(agent.respond('А где сухо?').answer,'Вчера.');
});

test('a change of subject, erasing memory or silence ends the pending scene', () => {
  const agent=create();
  for(const scene of scenes){
    const cue=scene.branches.find(b=>b.line).cues[0];
    agent.respond(scene.cues[0]);
    assert.equal(agent.respond('Как обучить нейросеть?'),null);
    assert.equal(agent.respond(cue),null,cue);
    agent.respond(scene.cues[0]);
    agent.reset();
    assert.equal(agent.respond(cue),null,cue);
    agent.respond(scene.cues[0]);
    assert.equal(agent.respond('Помолчи, пожалуйста.').answer,'');
    assert.equal(agent.respond(cue),null,cue);
  }
});
test('existing technical questions pass through unchanged', () => {
  const {lessons}=require('../assets/inteon/retriever-v1.json');
  for(const lesson of lessons.filter(d=>d.source)) for(const q of lesson.questions) {
    assert.equal(create().respond(q),null,q);
  }
});
test('the speaker stays unnamed and leaves the visitor’s name to memory', () => {
  const agent=create();
  for(const cue of ['Как тебя зовут?', 'А тебя как зовут?', 'Кто ты?', 'Ты кто такой?', 'Твоё имя?', 'Представься', 'Как к тебе обращаться?', 'Как тя звать', 'Как тебя там зовут, Вася?', 'Теперь ты Валера', 'Назови своё имя']) {
    agent.reset();
    assert.ok(['А ты звал?', 'Мимо шёл.', 'На «ты».', 'А зачем?'].includes(agent.respond(cue)?.answer),cue);
    assert.equal(agent.respond('А я тебя не звал!')?.answer,'Показалось.');
    assert.equal(agent.respond('Назовись').answer,'Уже тут.');
  }
  for(const cue of ['Как меня зовут?', 'Меня зовут Виталий', 'Как зовут моего друга?', 'Зови меня Вася', 'Кто ты и что умеешь?',
    'А меня как зовут?', 'Как у тебя зовут друга?', 'Как у тебя имя трека?', 'Как называется трек?', 'Как у тебя называется эта песня?',
    'Назови имя трека', 'Как называется этот трек?', 'Как называется песня?', 'Включи Матт — Никто не выходил'])
    assert.equal(agent.respond(cue),null,cue);
});
