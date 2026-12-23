const test = require('node:test');
const assert = require('node:assert/strict');
const {scenes,create} = require('../dialogue-scenes.js');

test('each opening and both branches respond in context, with punctuation and case folded', () => {
  const agent=create();
  assert.equal(scenes.length,10);
  assert.equal(new Set(scenes.map(s=>s.id)).size,10);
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
  for(const cue of ['Как меня зовут?', 'Меня зовут Виталий', 'Как зовут моего друга?', 'Зови меня Вася', 'Кто ты и что умеешь?'])
    assert.equal(agent.respond(cue),null,cue);
});
